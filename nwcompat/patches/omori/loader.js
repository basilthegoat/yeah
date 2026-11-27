nwcompat.patches.push({
    stage: "presetup",
    target: "omori",
    name: "loader",
    patch: () => {
        const pp = require("path");
        const fs = window.require("fs");
        const crypto = require("crypto");

        const algorithm = "aes-256-ctr";
        let steamkey = String(window.nw.App.argv).replace("--", "");

        const applySteamLibrary = (plugins) => {
            const i = plugins.slice(0, 16);
            plugins = plugins.slice(16);
            const d = crypto.createDecipheriv(algorithm, steamkey, i);
            const r = Buffer.concat([d.update(plugins), d.final()]);
            return r;
        };

        const exists = (path) => {
            try {
                return fs.existsSync(path);
            } catch (e) {
                // Some OneLoader VFS implementations throw instead of returning false
                return false;
            }
        };

        PluginManager.nwcompatReadScript = function (name) {
            const buffer = fs.readFileSync(name);

            if (name.contains("vorbis")) {
                return buffer.toString();
            }

            // Plaintext mod plugin (.js) — never decrypt, it is not AES encrypted
            if (/\.js$/i.test(name)) {
                return buffer.toString();
            }

            // Encrypted vanilla plugin (.OMORI) — decrypt, but tolerate mods that
            // ship a file with a non-standard extension
            try {
                const decrypted = applySteamLibrary(buffer).toString();
                new Function(decrypted);
                return decrypted;
            } catch (e) {
                console.warn(`[nwcompat:loader] Decrypt failed for '${name}', using plaintext`);
                return buffer.toString();
            }
        };

        PluginManager.loadScript = function (name) {
            const base = pp.dirname(process.mainModule.filename);
            const omoriName = name.contains("vorbis") ? name : name.replace(/\.js$/i, ".OMORI");
            let loadName = name;

            if (!name.contains("vorbis")) {
                const jsPath = `${base}/${this._path}${name}`;
                const omoriPath = `${base}/${this._path}${omoriName}`;

                // Priority: plaintext .js first. OneLoader mods ship .js files and
                // must override the vanilla .OMORI plugin with the same name.
                // Vanilla plugins only exist as .OMORI, so they still fall through.
                if (exists(jsPath)) {
                    loadName = name;
                } else if (exists(omoriPath)) {
                    loadName = omoriName;
                } else {
                    console.warn(`[nwcompat:loader] Plugin not found: '${jsPath}' / '${omoriPath}'`);
                }
            }

            let url = `${this._path}${loadName}`;
            let source;

            try {
                source = PluginManager.nwcompatReadScript(`${base}/${url}`);
            } catch (e) {
                // OneLoader VFS may give false negatives from existsSync(); retry
                // with the other extension before giving up.
                const altName = loadName === omoriName ? name : omoriName;
                console.warn(`[nwcompat:loader] '${url}' failed to load, retrying as '${altName}'`, e);
                url = `${this._path}${altName}`;
                source = PluginManager.nwcompatReadScript(`${base}/${url}`);
            }

            const script = document.createElement("script");
            script.type = "text/javascript";
            script.onerror = this.onError.bind(this);
            script._url = url;
            script.setAttribute("_url", url);

            const data = { name, source };
            nwcompat.runPatches("scriptload", data);
            script.innerHTML = data.source;

            document.body.appendChild(script);
        };
    },
});
