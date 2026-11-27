nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "safe-drawimage",
    patch: () => {
        const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
            if (image instanceof HTMLImageElement) {
                if (image.naturalWidth === 0 || image.complete === false) {
                    // Gambar belum siap atau gagal load, abaikan agar tidak crash
                    return;
                }
            }
            try {
                return originalDrawImage.call(this, image, ...args);
            } catch (e) {
                console.warn("[SafeDrawImage] Caught drawImage error:", e);
            }
        };
    }
});
