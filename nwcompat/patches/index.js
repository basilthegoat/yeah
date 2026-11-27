require("./common/gamepad");
require("./common/loader");
require("./common/misc");
require("./common/pixi");
require("./common/performance");

require("./instarsandtime/loader");

require("./omori/loader");
require("./omori/pixi");
require("./omori/misc");
require("./omori/plugins_undo");
require("./omori/performance");
require("./omori/oneloader");
require("./omori/YSP_VideoPlayer");
require("./omori/safedraw");
require("./omori/nullguard");

nwcompat.runPatches("preload");
