nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "event-nullguard",
    patch: () => {
        if (typeof Game_Event === "undefined") return;
        const oRefresh = Game_Event.prototype.refresh;
        Game_Event.prototype.refresh = function() {
            try {
                return oRefresh.call(this);
            } catch (e) {
                console.error("[NullGuard] Game_Event.refresh error on map=" + this._mapId + " event=" + this._eventId + ":", e && e.stack ? e.stack : e);
                try {
                    // Fallback: pastikan page dasar tetap di-setup kalau wrapper plugin crash
                    var newPageIndex = this._erased ? -1 : this.findProperPageIndex();
                    if (this._pageIndex !== newPageIndex) {
                        this._pageIndex = newPageIndex;
                        this.setupPage();
                    }
                } catch (e2) {}
            }
        };
    }
});
