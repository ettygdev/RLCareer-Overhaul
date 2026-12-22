#include "bakkesmod/plugin/bakkesmodplugin.h"
#include "bakkesmod/core/loadout_structs.h"
#include "bakkesmod/wrappers/items/ItemsWrapper.h"
#include <array>
#include <string>
#include <vector>

namespace {
constexpr auto titleSlot = static_cast<int>(pluginsdk::Equipslot::PLAYERTITLE);
constexpr std::array titleEvents{
    "Function TAGame.PRI_TA.OnTitleChanged",
    "Function TAGame.PRI_TA.SyncPlayerTitle",
    "Function TAGame.PRI_TA.UpdateTitleFromLoadout",
};
}

class CareerTitleProbe final : public BakkesMod::Plugin::BakkesModPlugin {
    void onLoad() override {
        for (const char* event : titleEvents) {
            gameWrapper->HookEventPost(event, [this](const std::string& name) {
                if (trace_ && !gameWrapper->IsInOnlineGame() && remainingEvents_ > 0) {
                    --remainingEvents_;
                    cvarManager->log("Overhaul title probe: " + name);
                }
            });
        }
        cvarManager->registerNotifier("rlc_title_probe", [this](std::vector<std::string> args) {
            if (args.size() == 2 && args[1] == "stop") {
                trace_ = false;
                cvarManager->log("Overhaul title probe: tracing disabled.");
                return;
            }
            if (gameWrapper->IsInOnlineGame()) {
                cvarManager->log("Overhaul title probe: available only in menus and offline matches.");
                return;
            }
            if (args.size() == 2 && args[1] == "trace") {
                trace_ = true;
                remainingEvents_ = 30;
                cvarManager->log("Overhaul title probe: tracing up to 30 native PRI title events.");
            } else if (args.size() == 1 || (args.size() == 2 && args[1] == "snapshot")) {
                snapshot();
            } else {
                cvarManager->log("Usage: rlc_title_probe [snapshot|trace|stop]");
            }
        }, "Read-only offline title diagnostic", PERMISSION_ALL);
    }

    void onUnload() override {
        for (const char* event : titleEvents) gameWrapper->UnhookEventPost(event);
        cvarManager->removeNotifier("rlc_title_probe");
    }

    void snapshot() {
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) {
            cvarManager->log("Overhaul title probe: item data unavailable in this screen.");
            return;
        }
        auto catalog = items.GetAllProducts();
        int catalogTitles = 0;
        if (!catalog.IsNull()) {
            for (int index = 0; index < catalog.Count(); ++index) {
                if (isTitle(catalog.Get(index))) ++catalogTitles;
            }
        }
        auto owned = items.GetOwnedProducts();
        int ownedTitles = 0;
        if (!owned.IsNull()) {
            for (int index = 0; index < owned.Count(); ++index) {
                auto entry = owned.Get(index);
                if (entry && isTitle(entry.GetProduct())) ++ownedTitles;
            }
        }
        cvarManager->log("Overhaul title probe: catalog title products = " +
                         std::to_string(catalogTitles) + ", owned title products = " +
                         std::to_string(ownedTitles));
        auto loadout = items.GetCurrentLoadout(0);
        if (!loadout) return;
        auto slots = loadout.GetLoadout();
        if (!slots.IsNull() && slots.Count() > titleSlot) {
            cvarManager->log("Overhaul title probe: current blue loadout title slot = " +
                             std::to_string(slots.Get(titleSlot)));
        }
    }

    static bool isTitle(ProductWrapper product) {
        if (!product) return false;
        auto slot = product.GetSlot();
        return slot && slot.GetSlotIndex() == titleSlot;
    }

    bool trace_ = false;
    int remainingEvents_ = 0;
};

BAKKESMOD_PLUGIN(CareerTitleProbe, "Overhaul Offline Title Probe", "0.1.0", PLUGINTYPE_FREEPLAY)
