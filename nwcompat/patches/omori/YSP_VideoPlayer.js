// YSP_VideoPlayer patched for pixi v6
// merged with patches from GTP_OmoriFixes
// source: https://github.com/suppayami/yami-small-plugins

/*:
 * @plugindesc v1.0.0 Plugin used for playing video.
 * @author Dr.Yami
 *
 * @help
 * Use script call:
 *   ysp.VideoPlayer.loadVideo(videoName) - Preload Video
 *   ysp.VideoPlayer.releaseVideo(videoName) - Release memory for a Video
 *   ysp.VideoPlayer.newVideo(videoName, id) - Create new Video object with id
 *   ysp.VideoPlayer.playVideoById(id) - Play a Video object by id
 *   ysp.VideoPlayer.stopVideoById(id) - Stop a Video object by id
 *   ysp.VideoPlayer.setLoopById(id) - Make a Video object playing loop by id
 *   ysp.VideoPlayer.getVideoById(id) - Get Video object by id
 *   ysp.VideoPlayer.isReady() - Check if all videos have been loaded
 *
 * Video Object is a PIXI.Sprite object, can be re-position by modifying x and y props
 * To preload a (or many) video(s), use loadVideo(videoName) followed by a loop in
 * an event, break the loop when isReady() returns true
 */

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "YSP_VideoPlayer",
    patch: () => {
        let videoCache = {};
        let videoMap = {};
        let videoErrored = {};

        /**
         * Play a video element without ever leaking an unhandled rejection.
         * Waits for data when the video is not ready yet and retries with
         * backoff — this is the main freeze source on Android WebView.
         */
        const safePlay = (source, videoName) => {
            if (!source) return;

            const attempt = (retry) => {
                if (!source || source.ended) return;
                if (!source.paused && source.readyState >= 2) return;

                let playPromise = null;
                try {
                    playPromise = source.play();
                } catch (e) {
                    console.warn(`[nwcompat:video] play() threw (${retry}):`, e);
                }

                if (playPromise && typeof playPromise.catch === "function") {
                    playPromise.catch((e) => {
                        if (retry >= 15) {
                            console.warn(`[nwcompat:video] '${videoName}' gave up playing:`, e);
                            videoErrored[videoName] = true;
                            return;
                        }
                        setTimeout(() => attempt(retry + 1), Math.min(100 + retry * 150, 2000));
                    });
                }
            };

            if (source.readyState < 2) {
                const onCanPlay = () => {
                    source.removeEventListener("canplay", onCanPlay);
                    source.removeEventListener("loadeddata", onCanPlay);
                    attempt(0);
                };
                source.addEventListener("canplay", onCanPlay);
                source.addEventListener("loadeddata", onCanPlay);
            }
            attempt(0);
        };

        const loadVideo = (videoName) => {
            if (videoCache[videoName]) {
                return videoCache[videoName];
            }
            /**
             * @type {import('pixi.js').Texture<import('pixi.js').VideoResource>}
             */
            let texture = PIXI.Texture.from(`movies/${videoName}`, { resourceOptions: { autoPlay: false } });

            const source = texture.baseTexture.resource.source;
            videoErrored[videoName] = false;

            try {
                // Android WebView: preload everything, allow playback without gesture
                source.preload = "auto";
                source.playsInline = true;
                if (typeof source.setAttribute === "function") {
                    source.setAttribute("playsinline", "");
                    source.setAttribute("webkit-playsinline", "");
                }
            } catch (e) {}

            // Debug event listeners
            [
                "abort",
                "canplay",
                "canplaythrough",
                "durationchange",
                "emptied",
                "encrypted",
                "ended",
                "error",
                "loadeddata",
                "loadedmetadata",
                "loadstart",
                "pause",
                "play",
                "playing",
                "progress",
                "ratechange",
                "seeked",
                "seeking",
                "stalled",
                "suspend",
                "timeupdate",
                "volumechange",
                "waiting",
                "waitingforkey",
            ].forEach((name) => {
                source.addEventListener(name, (e) => {
                    console.log(
                        `${e.type}: ${e.target.currentTime}/${e.target.duration}, net: ${e.target.networkState}, ready: ${e.target.readyState}`,
                        e,
                        e.target.error
                    );
                });
            });

            // Recover from stalled/error states that can cause freeze
            source.addEventListener("stalled", () => {
                console.warn(`[nwcompat:video] Video '${videoName}' stalled, attempting recovery`);
                if (source.readyState < 3 && !source.paused) {
                    // Just try to play again, don't reset currentTime (risky)
                    safePlay(source, videoName);
                }
            });

            source.addEventListener("error", (e) => {
                console.error(`[nwcompat:video] Video '${videoName}' error:`, e.target.error);
                videoErrored[videoName] = true;
            });

            videoCache[videoName] = texture;
            return texture;
        };

        const newVideo = (videoName, id = "video") => {
            /**
             * @type {import('@nwcompat').ResourceSprite<import('pixi.js').VideoResource>}
             */
            let video = new PIXI.Sprite(loadVideo(videoName));
            video.update = () => {
                // Guard: only update texture if video source is ready
                const source = video.texture.baseTexture.resource.source;
                if (!source || source.readyState < 2) return; // HAVE_CURRENT_DATA minimum

                try {
                    video.texture.update();
                } catch (e) {
                    console.warn("[nwcompat:video] texture.update() failed:", e);
                    return;
                }

                const baseTexture = video.texture.baseTexture;
                if (video.width !== baseTexture.width || video.height !== baseTexture.height) {
                    video.width = baseTexture.width;
                    video.height = baseTexture.height;
                }
            };
            videoMap[id] = video;

            // Making video responsive to BGM audio;
            video.texture.baseTexture.resource.source.volume *= ConfigManager.bgmVolume / 100;
            video.texture.baseTexture.resource.source.loop = false; // Being sure that the video does not loop

            return video;
        };

        const playVideo = (video) => {
            if (!video) return;
            SceneManager._scene._spriteset.addVideo(video);

            const source = video.texture.baseTexture.resource.source;
            if (Number.isFinite(source.duration) && source.currentTime >= source.duration) {
                // chrome issue
                source.currentTime = 0;
            }

            safePlay(source, video.texture.baseTexture.resource.src || "video");
        };

        const playVideoById = (id) => {
            let video = getVideoById(id);
            playVideo(video);
        };

        const playVideos = () => {
            if (Object.keys(videoMap).length <= 0) return;

            for (let id in videoMap) {
                let video = videoMap[id];

                if (!video) continue;
                if (!video.texture) continue;
                const source = video.texture.baseTexture.resource.source;
                if (!source || !source.paused) continue;

                if (!!hasVideoFinished(id)) {
                    continue;
                }
                safePlay(source, id);
            }
        };

        const pauseVideos = () => {
            if (Object.keys(videoMap).length <= 0) return;

            for (let id in videoMap) {
                let video = videoMap[id];

                if (!video) continue;
                if (!video.texture) continue;
                if (video.texture.baseTexture.resource.source.paused) continue;

                video.texture.baseTexture.resource.source.pause();
            }
        };

        const stopVideo = (video) => {
            if (!video) return;
            if (SceneManager._scene && SceneManager._scene._spriteset) {
                SceneManager._scene._spriteset.removeVideo(video);
            }
            const source = video.texture && video.texture.baseTexture && video.texture.baseTexture.resource && video.texture.baseTexture.resource.source;
            if (source) {
                source.pause();
            }
        };

        const stopVideoById = (id) => {
            const video = getVideoById(id);
            stopVideo(video);
            delete videoMap[id];
        };

        const setLoop = (video) => {
            video.texture.baseTexture.resource.source.loop = true;
        };

        const setLoopById = (id) => {
            const video = getVideoById(id);
            setLoop(video);
        };

        const releaseVideo = (videoName) => {
            const texture = videoCache[videoName];
            if (texture) {
                try {
                    const source = texture.baseTexture && texture.baseTexture.resource && texture.baseTexture.resource.source;
                    if (source) {
                        source.pause();
                        source.removeAttribute("src");
                        source.load();
                    }
                    texture.destroy(true);
                } catch (e) {}
            }
            delete videoErrored[videoName];
            delete videoCache[videoName];
        };

        const getVideoById = (id) => {
            return videoMap[id];
        };

        const isReady = () => {
            return !Object.entries(videoCache).some(([name, video]) => {
                if (videoErrored[name]) return false;
                if (video.baseTexture.valid) return false;
                const source = video.baseTexture.resource && video.baseTexture.resource.source;
                if (source && (source.error || source.readyState >= 2)) return false;
                return true;
            });
        };

        const hasVideoFinished = (id) => {
            const video = getVideoById(id);
            if (!video) {
                console.warn(`It seems that video of ID "${id}" was not playing. The method will return TRUE`);
                return true;
            }

            const source = video.texture.baseTexture.resource.source;
            if (!source) return true;
            if (source.error) return true;
            if (source.ended) return true;
            if (!Number.isFinite(source.duration) || source.duration <= 0) return false;
            return source.currentTime >= source.duration;
        };

        Spriteset_Base = class extends Spriteset_Base {
            createUpperLayer() {
                this.createVideos();
                super.createUpperLayer();
            }

            createVideos() {
                this._videosContainer = new Sprite();
                this.addChild(this._videosContainer);
            }

            addVideo(video) {
                this._videosContainer.addChild(video);
            }

            removeVideo(video) {
                this._videosContainer.removeChild(video);
            }
        };

        window.ysp = window.ysp || {};
        window.ysp.VideoPlayer = {
            newVideo,
            loadVideo,
            playVideo,
            playVideoById,
            playVideos, // GTP_OmoriFixes
            pauseVideos, // GTP_OmoriFixes
            stopVideoById,
            setLoopById,
            releaseVideo,
            getVideoById,
            isReady,
            hasVideoFinished, // GTP_OmoriFixes
        };
    },
});
