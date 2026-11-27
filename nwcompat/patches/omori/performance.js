nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "performance",
    patch: () => {
        const pp = require("path");
        const fs = window.require("fs");

        const oSceneManager = { initGraphics: SceneManager.initGraphics };
        SceneManager.initGraphics = function () {
            oSceneManager.initGraphics.call(this, ...arguments);

            this._renderTexture = PIXI.RenderTexture.create({
                width: Graphics.width,
                height: Graphics.height,
            });
            this._backgroundSprite = new PIXI.Sprite(this._renderTexture);

            // GTP_OmoriFixes
            // create a ticker without maxFPS
            this.ticker = new PIXI.Ticker();
            this.ticker.add(this.update, this);
            this.ticker.start();

            const win = window.nw.Window.get();

            // Always define the helper: OMORI/GTP_OmoriFixes calls it from the
            // minimize handler, but it does not exist in every game version.
            this._clearMinimizeHandler = function () {
                if (this._minimizeHandler != null) {
                    clearInterval(this._minimizeHandler);
                    this._minimizeHandler = null;
                }
            };

            win.on("minimize", () => {
                this._clearMinimizeHandler();
                this._minimizeHandler = setInterval(() => {
                    if (WebAudio._masterVolume <= 0) {
                        this._clearMinimizeHandler();
                        return;
                    }
                    this.updateWebAudio();
                    if (typeof this.updateVideos === "function") {
                        this.updateVideos();
                    }
                }, 25);
            });

            win.on("restore", () => {
                this._clearMinimizeHandler();
            });
        };

        SceneManager.snapForBackground = function () {
            Graphics._renderer.render(this._scene, {
                renderTexture: this._renderTexture,
            });
        };

        // GTP_OmoriFixes
        SceneManager.update = function () {
            Graphics.tickStart();
            try {
                this.updateManagers();
                this.updateMain();
            } catch (e) {
                this.catchException(e);
            }
            this.renderScene();
            Graphics.tickEnd();
        };

        Scene_Menu.prototype.createBackground =
            Scene_OmoMenuBase.prototype.createBackground =
            Scene_OmoBlackLetterMenu.prototype.createBackground =
            Scene_OmoriQuest.prototype.createBackground =
            Scene_OmoriItemShop.prototype.createBackground =
            Sprite_MapCharacterTag.prototype.createBackground =
                Scene_MenuBase.prototype.createBackground;

        Sprite_MapCharacterTag.prototype.show = function () {
            this._index = 0;
            this.refreshPartySprites();
            this.resetPartySprites();
            SceneManager.snapForBackground();
            this._partySpritesContainer.opacity = 0;
            this.startStartupAnim();
            this._released = false;
            this._finished = false;
        };

        DataManager._cacheMap = Yanfly.PreloadedMaps;
        DataManager._cacheData = {};
        DataManager._cacheTiledMap = [];
        DataManager._cacheTileset = [];

        const oDataManager = {
            loadMapData: DataManager.loadMapData,
            loadDataFile: DataManager.loadDataFile,
            loadTiledMapData: DataManager.loadTiledMapData,
            loadTilesetData: DataManager.loadTilesetData,
        };

        // GTP_OmoriFixes
        DataManager.loadMapData = function (mapId) {
            if (!!Utils.isOptionValid("test")) {
                return oDataManager.loadMapData.call(this, ...arguments);
            }

            if (mapId > 0) {
                // Async load token: discards stale responses when the map changes
                // again before the previous read finishes (random freeze source)
                this._loadToken = (this._loadToken || 0) + 1;
                const token = this._loadToken;
                const isStale = () => token !== this._loadToken;

                this._mapLoader = false;
                window["$dataMap"] = null;
                Graphics.startLoading();

                if (this._cacheMap[mapId]) {
                    new Promise((resolve) => resolve()).then(() => {
                        if (isStale()) return;
                        window["$dataMap"] = this._cacheMap[mapId];

                        DataManager.onLoad(window["$dataMap"]);
                        Graphics.endLoading();
                        this._mapLoader = true;
                    });
                } else {
                    const base = pp.dirname(process.mainModule.filename);
                    const filename = `${base}/data/Map${mapId.padZero(3)}.KEL`;
                    fs.readFile(filename, (err, buffer) => {
                        if (isStale()) return;
                        if (!!err || !buffer) {
                            console.error(err);
                            Graphics.printLoadingError(filename);
                            SceneManager.stop();
                            return;
                        }
                        try {
                            const data = Encryption.decrypt(buffer).toString();
                            window["$dataMap"] = this._cacheMap[mapId] = JSON.parse(data);
                        } catch (e) {
                            console.error(e);
                            Graphics.printLoadingError(filename);
                            SceneManager.stop();
                            return;
                        }

                        DataManager.onLoad(window["$dataMap"]);
                        Graphics.endLoading();
                        this._mapLoader = true;
                    });
                }

                this.loadTiledMapData(mapId);
            } else {
                this.makeEmptyMap();
                this.unloadTiledMapData();
            }
        };

        // GTP_OmoriFixes
        DataManager.loadDataFile = function (name, src) {
            if (!!Utils.isOptionValid("test")) {
                return oDataManager.loadDataFile.call(this, ...arguments);
            }

            if (this._cacheData[name]) {
                new Promise((resolve) => resolve()).then(() => {
                    window[name] = this._cacheData[name];
                    DataManager.onLoad(window[name]);
                });
            } else {
                const base = pp.dirname(process.mainModule.filename);
                const filename = `${base}/data/${src}`;
                fs.readFile(filename, (err, buffer) => {
                    if (!!err || !buffer) {
                        console.error(`[nwcompat:performance] failed to read '${filename}'`, err);
                        return;
                    }
                    try {
                        const data = Encryption.decrypt(buffer).toString();
                        window[name] = this._cacheData[name] = JSON.parse(data);
                        DataManager.onLoad(window[name]);
                    } catch (e) {
                        console.error(`[nwcompat:performance] failed to parse '${filename}'`, e);
                    }
                });
            }
        };

        // YED_Tiled
        DataManager.loadTiledMapData = function (mapId) {
            if (!!Utils.isOptionValid("test")) {
                return oDataManager.loadTiledMapData.call(this, ...arguments);
            }

            this.unloadTiledMapData();

            const token = this._loadToken;
            const isStale = () => token !== undefined && token !== this._loadToken;

            if (this._cacheTiledMap[mapId]) {
                new Promise((resolve) => resolve()).then(() => {
                    if (isStale()) return;
                    DataManager._tempTiledData = this._cacheTiledMap[mapId];
                    DataManager.loadTilesetData();
                    DataManager._tiledLoaded = true;
                });
            } else {
                const base = pp.dirname(process.mainModule.filename);
                const filename = `${base}/maps/map${mapId}.AUBREY`;
                fs.readFile(filename, (err, buffer) => {
                    if (isStale()) return;
                    if (!!err || !buffer) {
                        console.error(err);
                        Graphics.printLoadingError(filename);
                        SceneManager.stop();
                        return;
                    }
                    try {
                        const decrypt = Encryption.decrypt(buffer);
                        DataManager._tempTiledData = this._cacheTiledMap[mapId] = JSON.parse(decrypt.toString());
                    } catch (e) {
                        console.error(e);
                        Graphics.printLoadingError(filename);
                        SceneManager.stop();
                        return;
                    }
                    DataManager.loadTilesetData();
                    DataManager._tiledLoaded = true;
                });
            }
        };

        // YED_Tiled
        DataManager.loadTilesetData = function () {
            const token = this._loadToken;
            const isStale = () => token !== undefined && token !== this._loadToken;

            for (const tileset of DataManager._tempTiledData.tilesets) {
                if (!tileset.source) continue;

                const filename = tileset.source.replace(/^.*[\\\/]/, "");

                if (this._cacheTileset[filename]) {
                    Object.assign(tileset, this._cacheTileset[filename]);
                } else {
                    DataManager._tilesetToLoad++;
                    if (Utils.isOptionValid("test")) {
                        const xhr = new XMLHttpRequest();

                        xhr.open("GET", "./maps/" + filename);
                        xhr.overrideMimeType("application/json");

                        xhr.onreadystatechange = function () {
                            if (xhr.readyState === 4) {
                                if (xhr.status === 200 || xhr.responseText !== "") {
                                    const data = JSON.parse(xhr.responseText);
                                    this._cacheTileset[filename] = data;
                                    Object.assign(tileset, data);
                                }
                                DataManager._tilesetToLoad--;
                            }
                        };

                        xhr.send();
                    } else {
                        var base = pp.dirname(process.mainModule.filename);
                        fs.readFile(base + "/maps/" + filename.replace(".json", ".AUBREY"), (err, buffer) => {
                            if (isStale()) {
                                DataManager._tilesetToLoad--;
                                return;
                            }
                            try {
                                if (!!err || !buffer) throw err || new Error("empty buffer");
                                const data = JSON.parse(Encryption.decrypt(buffer).toString());
                                this._cacheTileset[filename] = data;
                                Object.assign(tileset, data);
                            } catch (e) {
                                console.error(`[nwcompat:performance] failed to load tileset '${filename}'`, e);
                            } finally {
                                DataManager._tilesetToLoad--;
                            }
                        });
                    }
                }
            }
        };
    },
});
