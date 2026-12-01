#include <array>
#include <Windows.h>
#include <Xinput.h>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <initializer_list>
#include <filesystem>
#include <fstream>
#include <algorithm>
#include <cwctype>
#include <map>
#include <set>
#include <charconv>
#include <bit>
#include <utility>
#include <sstream>
#include <optional>
#include <string>
#include <vector>
#include "bakkesmod/plugin/bakkesmodplugin.h"
#include "bakkesmod/wrappers/MenuStackWrapper.h"
#include "bakkesmod/wrappers/Engine/WorldInfoWrapper.h"
#include "bakkesmod/wrappers/items/attributes/ProductAttributeWrapper.h"

namespace {
constexpr auto selectedEvent = "Function TAGame.GFxData_PlayerTitles_TA.UpdateSelectedTitle";
constexpr auto refreshEvent = "Function TAGame.GFxData_PlayerTitles_TA.UpdatePlayerTitles";
constexpr auto tableEvent = "Function ProjectX.GFxDataStore_X.SetASValue";
constexpr auto equipEvent = "Function TAGame.GFxData_PlayerTitles_TA.SetPlayerTitle";
constexpr auto removeEvent = "Function TAGame.GFxData_PlayerTitles_TA.OnRemoved";
constexpr auto menuEvent = "Function TAGame.GFxData_MainMenu_TA.HandleTopMenuChange";
constexpr auto shellEvent = "Function TAGame.GFxData_PlayerTitles_TA.OnShellSet";
constexpr auto enteredMenuEvent = "Function TAGame.GFxData_MainMenu_TA.OnEnteredMainMenu";
constexpr auto mainShellEvent = "Function TAGame.GFxData_MainMenu_TA.OnShellSet";
constexpr auto mainRemoveEvent = "Function TAGame.GFxData_MainMenu_TA.OnRemoved";
constexpr auto garageSlotEvent = "Function TAGame.GFxData_Garage_TA.SetSlot";
constexpr auto garageRemoveEvent = "Function TAGame.GFxData_Garage_TA.OnRemoved";
constexpr auto garageEquipEvent = "Function TAGame.GFxData_Garage_TA.EquipProduct";
constexpr auto clearHoverEvent = "Function TAGame.GFxData_Garage_TA.ClearPreviewProduct";
constexpr auto hoverEvent = "Function TAGame.GFxData_Garage_TA.SetPreviewProduct";
constexpr auto productDataEvent = "Function TAGame.GFxData_Products_TA.UpdateProductData";
constexpr auto productLoadedEvent = "Function TAGame.GFxData_Products_TA.OnProductLoaded";
constexpr auto productRemoveEvent = "Function TAGame.GFxData_Products_TA.OnRemoved";
constexpr auto favoriteEvent = "Function TAGame.GFxData_Products_TA.SetIsFavorited";
constexpr auto createRowEvent = "Function ProjectX.GFxDataStore_X.CreateObject";
constexpr auto dropSeenEvent = "Function TAGame.GFxData_MultiItemDrops_TA.ShowedGroup";
constexpr auto allDropsSeenEvent = "Function TAGame.GFxData_MultiItemDrops_TA.AllGroupsShown";
constexpr auto dropEquipEvent = "Function TAGame.GFxData_MultiItemDrops_TA.EquipNow";
constexpr auto dropCanEquipEvent = "Function TAGame.GFxData_MultiItemDrops_TA.CanEquipNow";
constexpr auto dropCanEquipProductEvent = "Function TAGame.GFxData_MultiItemDrops_TA.CanEquipNowByProduct";
constexpr auto filterEvent = "Function TAGame.GFxData_ProductFilter_TA.FilterProducts";
constexpr auto crateFinishedEvent = "Function TAGame.PremiumGaragePreviewSet_TA.OnRevealFinished";
constexpr auto crateSetEntered = "Function TAGame.PremiumGaragePreviewSet_TA.EnterPremiumGarage";
constexpr auto crateBaseLoadout = "Function TAGame.PremiumGaragePreviewSet_TA.SetPreviewBaseLoadout";
constexpr auto nativeCrateRevealEvent = "Function TAGame.GFxData_MTXGarage_TA.ProductReveal";
constexpr auto unseenCrateEvent = "Function TAGame.GFxData_MultiItemDrops_TA.GetUnseenContainerDrops";
constexpr auto crateContentsEvent = "Function TAGame.GFxData_ContainerDrops_TA.GetPossibleContainerDrops";
constexpr auto crateButtonEvent = "Function TAGame.GFxData_MenuStack_TA.ButtonTriggered";
constexpr auto crateClickEvent = "Function TAGame.GFxData_Privileges_TA.TryToUsePsyNet";
constexpr auto cratePreviewQuery = "Function TAGame.GFxData_LocalPlayer_TA.HasContainerToOpen";
constexpr auto cratePreviewClear = "Function TAGame.GFxData_LocalPlayer_TA.ClearContainerToOpen";

struct Name { int index, number; };
struct Array { std::uintptr_t data; int count, capacity; };
struct CountParams { Name table; int value; };
struct IntParams { Name table; int row; Name column; int value; };
struct StringParams { Name table; int row; Name column; int padding; Array value; };
static_assert(sizeof(CountParams) == 12 && sizeof(IntParams) == 24 && sizeof(StringParams) == 40);

template<typename T> std::optional<T> read(std::uintptr_t address) {
    T value{};
    if (address < 0x10000 || !ReadProcessMemory(GetCurrentProcess(),
        reinterpret_cast<const void*>(address), &value, sizeof(value), nullptr)) return {};
    return value;
}
}

class NativeTitleLayout final : public BakkesMod::Plugin::BakkesModPlugin {
    ULONGLONG deadline_ = 0;
    unsigned mutations_ = 0;
    bool reported_ = false;
    bool testing_ = true;
    struct CareerTitle {
        std::size_t index;
        std::wstring label;
        std::string source, nativeId;
        std::wstring markup, icon;
        Name id{-1, 0};
        int row = -1, color = 0xEAF6FF, glow = 0;
        bool native = false;
    };
    struct Definition { Name id; std::wstring text; int color, glow; std::wstring markup, icon; };
    std::vector<CareerTitle> added_;
    std::filesystem::path folder_;
    std::string token_;
    std::string exportedTournamentTitles_;
    std::uintptr_t caller_ = 0, store_ = 0, lastCaller_ = 0;
    std::uintptr_t mainMenu_ = 0;
    bool garageMenuOpen_ = false;
    std::string layout_;
    int baseCount_ = 0, nativeSelection_ = 0;
    int inserted_ = 0, shown_ = -2;
    int mirrored_ = -1;
    bool profileOpen_ = false;
    ULONGLONG nextPoll_ = 0;
    std::shared_ptr<int> life_;
    struct CareerItem {
        std::size_t index;
        bool equipped, favorite;
        int quantity = 1;
        bool operator==(const CareerItem&) const = default;
    };
    struct ProductView { int id, slot; };
    struct EquipParams { int slot; std::uint32_t hash; std::uint8_t teamAction; };
    std::map<int, CareerItem> careerItems_;
    std::map<std::uint32_t, ProductView> visibleItems_;
    std::map<std::uint32_t, std::wstring> productLabels_;
    std::set<int> unlockedHere_;
    std::uintptr_t itemCache_ = 0, localPlayer_ = 0;
    std::uintptr_t garage_ = 0, menuShell_ = 0, previewActor_ = 0;
    std::uintptr_t refreshedTitleCaller_ = 0, titleClass_ = 0, lastPreviewActor_ = 0;
    std::vector<int> lastPreviewCosmetics_;
    std::string titleWaitReason_;
    ULONGLONG nextCaseExport_ = 0;
    std::uintptr_t exportedLootTable_ = 0;
    int exportedLootCount_ = 0;
    bool casesExported_ = false;
    static constexpr int rewardItemsSlot = 11;
    std::map<int, std::uint32_t> containerHashes_;
    std::map<std::pair<int, int>, std::uint32_t> rewardHashes_;
    std::set<std::uint32_t> containers_, displayedCases_;
    std::set<int> availableCases_;
    std::string crateProbeSession_;
    std::uint32_t crateProbeHash_ = 0, careerPreviewHash_ = 0;
    ULONGLONG crateRequestUntil_ = 0;
    bool careerButtonReady_ = false, careerButtonMissing_ = false;
    std::uintptr_t crateProbePlayer_ = 0, cratePreviewStateStore_ = 0;
    ULONGLONG crateProbeDeadline_ = 0, crateProbeObserveUntil_ = 0;
    // This temporary row is borrowed by the synchronous native getter.
    alignas(Array) std::array<unsigned char, 128> crateContentsRow_{};
    std::optional<Array> originalCrateContents_;
    std::uintptr_t crateContentsAddress_ = 0, crateContentsCall_ = 0;
    std::wstring crateContentsHashes_;
    std::uintptr_t crateCar_ = 0;
    std::vector<int> crateCosmetics_;
    std::uint32_t crateContentsLogged_ = 0;
    std::map<std::uint32_t, int> crateRarityTiles_;
    std::map<int, std::uint32_t> stockRarityThumbnails_;
    std::vector<bool> crateHasNativeThumbnail_;
    bool lookedForRarityThumbnails_ = false;

    std::string revealBlocked_;
    std::uintptr_t observedPremiumSet_ = 0, observedPremiumWorld_ = 0;
    bool requestedPremiumSet_ = false, crateRarityLogged_ = false;
    int previewStock_ = -1;
    std::uintptr_t crateUiView_ = 0;
    bool cratePreviewHidden_ = false, rarityPreviewDetached_ = false;
    bool crateOpenFocused_ = false;
    std::optional<WORD> previousCrateButtons_;
    std::array<int, 3> crateInputKeys_{};
    int hoveredGarageSlot_ = -1;
    int heldCrateReceipt_ = 0, heldCrateProduct_ = 0;

    ULONGLONG directPreviewDeadline_ = 0, crateNoticeDeadline_ = 0;
    int crateNoticeReceipt_ = 0, crateNoticeAttempted_ = 0;
    bool crateNoticeSeen_ = false;
    std::uint32_t noticeContainerHash_ = 0;
    struct NativeCrateFlow {
        std::uintptr_t mtx = 0, drops = 0, set = 0, preview = 0;
        std::uintptr_t unseenAddress = 0, productSetAddress = 0;
        std::uintptr_t projectionOwner = 0, originalProductSet = 0;
        Array originalUnseen{};
        ProductInstanceID reward{}, noticeProduct{};
        std::uint32_t itemHash = 0;
        bool started = false, finishing = false, delivered = false;
    } nativeCrate_;






    std::set<std::uint32_t> nativeContainerHashes_;
    bool loggedContainerView_ = false;
    std::uintptr_t products_ = 0;
    bool productsDirty_ = false, previewFailureReported_ = false;
    bool hoverActive_ = false, previewPending_ = false, legacyPreviewChecked_ = false, applyingPreview_ = false;
    std::uintptr_t dropMenu_ = 0, receiptGroup_ = 0;
    std::uintptr_t queuingReceiptProduct_ = 0;
    std::uint32_t receiptHash_ = 0;
    int receiptNumber_ = 0, pendingReceiptEquip_ = 0;
    ULONGLONG pendingReceiptEquipUntil_ = 0;

    ULONGLONG lastReceiptAttempt_ = 0;
    std::uintptr_t revealSet_ = 0, revealSequenceOwner_ = 0;
    Name revealSequenceName_{-1, 0};
    ULONGLONG revealDeadline_ = 0, revealReadyDeadline_ = 0;
    int revealReceipt_ = 0;
    struct Receipt { std::size_t index; int number, product; };
    std::uint32_t pendingHash_ = 0;
    int garageSlot_ = -1;
    ULONGLONG pendingUntil_ = 0;
    Name nativeTitle_{}, list_{}, selector_{}, id_{}, text_{}, color_{}, glow_{}, selected_{};
    static constexpr int firstSyntheticId = 42000;
    static bool same(Name left, Name right) {
        return left.index == right.index && left.number == right.number;
    }
    static std::wstring normalize(std::wstring value) {
        std::erase_if(value, [](wchar_t c) { return !std::iswalnum(c); });
        std::transform(value.begin(), value.end(), value.begin(),
            [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
        return value;
    }
    static std::wstring fromUtf8(const std::string& value) {
        if (value.empty()) return {};
        const int size = static_cast<int>(value.size());
        const int wideSize = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(), size, nullptr, 0);
        if (wideSize <= 0) return {};
        std::wstring wide(wideSize, L'\0');
        MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(), size, wide.data(), wideSize);
        return wide;
    }
    static std::string toUtf8(const std::wstring& value) {
        if (value.empty()) return {};
        const auto size = static_cast<int>(value.size());
        const int bytes = WideCharToMultiByte(CP_UTF8, 0, value.data(), size, nullptr, 0, nullptr, nullptr);
        if (bytes <= 0) return {};
        std::string result(bytes, '\0');
        WideCharToMultiByte(CP_UTF8, 0, value.data(), size, result.data(), bytes, nullptr, nullptr);
        return result;
    }
    static std::string canonicalId(std::string id) {
        std::transform(id.begin(), id.end(), id.begin(),
            [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
        return id;
    }
    std::string fullName(Name value) {
        auto id = name(value);
        if (id != "?" && value.number > 0) id += "_" + std::to_string(value.number - 1);
        return id;
    }
    void exportTournamentTitles(const std::map<std::string, Definition>& catalog) {
        std::ostringstream buffer;
        for (const auto& [lower, title] : catalog) {
            if (!lower.starts_with("autotour_")) continue;
            const bool ssl = lower.find("_supersoniclegend_") != std::string::npos;
            const bool gc = lower.find("_grandchampion_") != std::string::npos;
            if (!ssl && !gc) continue;
            const auto requestedColor = [](int rgb) {
                const int r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255;
                return r >= 172 && b >= 125 && (g >= 172 || r > g + 24);
            };
            if (ssl && !requestedColor(title.glow ? title.glow : title.color)) continue;
            auto label = toUtf8(title.text);
            for (auto& ch : label) if (ch == '\r' || ch == '\n' || ch == '\t') ch = ' ';
            if (label.empty() || label.size() > 256) continue;
            buffer << fullName(title.id) << '\t' << label << '\t' << title.color << '\t' << title.glow << '\n';
        }
        const auto content = buffer.str();
        if (content.empty() || content == exportedTournamentTitles_) return;
        const auto target = folder_ / "overhaul-tournament-titles.tsv";
        const auto temporary = folder_ / "overhaul-tournament-titles.tmp";
        {
            std::ofstream file(temporary, std::ios::binary | std::ios::trunc);
            file << content;
            if (!file) return;
        }
        if (MoveFileExW(temporary.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING)) {
            exportedTournamentTitles_ = content;
            cvarManager->log("Overhaul native titles: exported available GC and SSL tournament definitions");
        }
    }
    static std::wstring getText(std::uintptr_t address, int maxLength = 512) {
        const auto str = read<Array>(address);
        if (!str || str->count <= 1 || str->count > maxLength || str->capacity < str->count) return {};
        std::wstring value(str->count, L'\0');
        if (!ReadProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(str->data),
            value.data(), value.size() * sizeof(wchar_t), nullptr) || value.back() != L'\0') return {};
        value.pop_back();
        return value;
    }
    static Definition definition(std::uintptr_t row) {
        return {read<Name>(row).value_or(Name{-1, 0}), getText(row + 8),
            read<int>(row + 0x24).value_or(0xEAF6FF) & 0xFFFFFF,
            read<int>(row + 0x28).value_or(0) & 0xFFFFFF, getText(row + 0x30), getText(row + 0x40)};
    }

    bool offline() {
        return !gameWrapper->IsInOnlineGame() && !gameWrapper->IsInFreeplay() &&
            !gameWrapper->IsInReplay() && !gameWrapper->GetGameEventAsServer();
    }
    Name findName(const char* label) {
        const int index = gameWrapper->GetFNameIndexByString(label);
        return index >= 0 && canonicalId(gameWrapper->GetFNameByIndex(index)) == canonicalId(label) ? Name{index, 0} : Name{-1, 0};
    }
    std::uintptr_t classOf(std::uintptr_t object) {
        return read<std::uintptr_t>(object + 0x50).value_or(0);
    }
    std::uintptr_t superOf(std::uintptr_t cls) {
        return read<std::uintptr_t>(cls + 0x80).value_or(0);
    }
    bool isKind(std::uintptr_t object, const char* type) {
        auto cls = classOf(object);
        for (unsigned depth = 0; cls && depth < 16; ++depth, cls = superOf(cls)) {
            if (objectName(cls) == type) return true;
        }
        return false;
    }
    std::uintptr_t objectProperty(std::uintptr_t object, const char* key) {
        auto cls = classOf(object);
        for (unsigned depth = 0; cls && depth < 16; ++depth, cls = superOf(cls)) {
            if (const auto offset = property(cls, key, 8)) {
                return read<std::uintptr_t>(object + *offset).value_or(0);
            }
        }
        return 0;
    }
    template<typename Params>
    bool call(const char* function, Params& args) {
        return callOn(store_, function, args, sizeof(Params));
    }
    template<typename Params>
    bool callOn(std::uintptr_t receiver, const char* function, Params& args, std::size_t parameterSize) {
        auto cls = classOf(receiver);
        std::uintptr_t fn = 0;
        for (unsigned depth = 0; cls && !fn && depth < 16; ++depth, cls = superOf(cls)) fn = field(cls, function);
        if (!fn || objectName(classOf(fn)) != "Function" ||
            read<std::uint16_t>(fn + 0x146) != parameterSize) return false;
        const auto vtable = read<std::uintptr_t>(receiver).value_or(0);
        const auto address = read<std::uintptr_t>(vtable + 67 * sizeof(void*)).value_or(0);
        HMODULE module{};
        if (!address || !GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS |
            GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, reinterpret_cast<LPCWSTR>(address), &module)
            || module != GetModuleHandleW(nullptr)) return false;
        reinterpret_cast<void(*)(std::uintptr_t, std::uintptr_t, void*)>(address)(receiver, fn, &args);
        return true;
    }
    std::map<int, CareerItem> purchasedItems(const std::string& contents) {
        std::map<int, CareerItem> result;
        std::istringstream input(contents);
        std::string line;
        std::getline(input, line);
        for (std::size_t index = 0; result.size() < 1024 && std::getline(input, line); ++index) {
            const bool loot = line.starts_with("loot\t");
            if (!loot && !line.starts_with("equip\t")) continue;
            if (line.back() == '\r') line.pop_back();
            const auto labelEnd = line.find('\t', 6);
            if (labelEnd == std::string::npos || labelEnd + 3 >= line.size() || line[labelEnd + 2] != '\t') continue;
            const auto separator = line.find(':', labelEnd + 3);
            if (separator == std::string::npos) continue;
            const auto category = line.substr(labelEnd + 3, separator - labelEnd - 3);
            if (category != "decal" && category != "wheels" && category != "boost" &&
                category != "antenna" && category != "topper" && category != "engine" &&
                category != "trail" && category != "goal" && category != "finish" &&
                category != "accent" && category != "anthem" && !loot) continue;
            int id = 0;
            const auto flag = line.find('\t', separator + 1);
            const auto idEnd = flag == std::string::npos ? line.size() : flag;
            const auto parsed = std::from_chars(line.data() + separator + 1, line.data() + idEnd, id);
            if (id > 0 && parsed.ec == std::errc{} && parsed.ptr == line.data() + idEnd) {
                const auto quantityStart = flag == std::string::npos ? std::string::npos : line.find('\t', flag + 1);
                const bool favorite = flag != std::string::npos && flag + 1 < line.size() && line[flag + 1] == '1';
                int quantity = 1;
                if (quantityStart != std::string::npos) {
                    const auto end = line.data() + line.size();
                    const auto parsedQuantity = std::from_chars(line.data() + quantityStart + 1, end, quantity);
                    if (parsedQuantity.ec != std::errc{} || parsedQuantity.ptr != end || quantity < 1) quantity = 1;
                }
                result.try_emplace(id, CareerItem{index, line[labelEnd + 1] == '1', favorite, quantity});
            }
        }
        return result;
    }
    std::optional<std::set<int>> cachedIds(std::uintptr_t cache) {
        const auto offset = property(classOf(cache), "Products", 16);
        if (!offset) return {};
        const auto array = read<Array>(cache + *offset);
        if (!array || array->count < 0 || array->count > 65536 || array->capacity < array->count) return {};
        std::vector<int> values(array->count);
        if (!values.empty() && !ReadProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(array->data),
            values.data(), values.size() * sizeof(int), nullptr)) return {};
        return std::set<int>(values.begin(), values.end());
    }
    void clearItems() {
        lastPreviewActor_ = 0;
        lastPreviewCosmetics_.clear();
        hoverActive_ = false;
        previewPending_ = false;
        if (objectName(classOf(itemCache_)) == "CachedUnlockedProducts_TA") {
            for (int id : unlockedHere_) callOn(itemCache_, "Remove", id, sizeof(id));
        }
        itemCache_ = 0;
        unlockedHere_.clear();
        careerItems_.clear();
        visibleItems_.clear();
        productLabels_.clear();
        displayedCases_.clear();
        availableCases_.clear();
        pendingHash_ = 0;
        productsDirty_ = false;
    }
    void clearLegacyItemOverride() {
        if (legacyPreviewChecked_) return;
        std::ifstream preview(folder_ / "overhaul-garage-preview.txt");
        std::string value;
        if (!std::getline(preview, value) || value.empty() || value.size() > 4096) return;
        auto code = cvarManager->getCvar("cl_itemmod_code");
        auto enabled = cvarManager->getCvar("cl_itemmod_enabled");
        if (!code || !enabled) return;
        legacyPreviewChecked_ = true;
        if (enabled.getBoolValue() && code.getStringValue() == value) {
            enabled.setValue(0);
            cvarManager->log("Overhaul native garage: cleared legacy career item override");
        }
    }
    void refreshItems(std::uintptr_t screen = 0) {
        const auto snapshot = session();
        if (!testing_ || !offline() || snapshot.empty()) { clearItems(); return; }
        if (screen) {
            const auto player = objectProperty(objectProperty(screen, "Shell"), "Player");
            if (player) localPlayer_ = player;
        }
        const auto profile = objectProperty(localPlayer_, "Profile");
        const auto save = objectProperty(profile, "SaveData");
        const auto cache = objectProperty(save, "CachedUnlockedProducts");
        if (cache != itemCache_) clearItems();
        if (objectName(classOf(cache)) != "CachedUnlockedProducts_TA") return;
        itemCache_ = cache;
        auto nextItems = purchasedItems(snapshot);
        if (!screen && nextItems == careerItems_) return;
        if (nextItems != careerItems_) {
            productsDirty_ = true;
            previewPending_ = true;
        }
        careerItems_ = std::move(nextItems);
        for (auto it = unlockedHere_.begin(); it != unlockedHere_.end();) {
            if (careerItems_.contains(*it)) { ++it; continue; }
            int id = *it;
            if (callOn(cache, "Remove", id, sizeof(id))) {
                it = unlockedHere_.erase(it);
                productsDirty_ = true;
            }
            else ++it;
        }
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        const auto existing = cachedIds(cache);
        if (!existing) return;
        for (const auto& [productId, item] : careerItems_) {
            if (existing->contains(productId) || !items.GetProduct(productId)) continue;
            int id = productId;
            if (callOn(cache, "Add", id, sizeof(id))) {
                unlockedHere_.insert(id);
                productsDirty_ = true;
                cvarManager->log("Overhaul native garage: unlocked career item " + std::to_string(id));
            }
        }
    }
    template<typename T>
    std::optional<int> inheritedProperty(std::uintptr_t cls, const char* key) {
        for (unsigned depth = 0; cls && depth < 16; ++depth, cls = superOf(cls)) {
            if (const auto offset = property(cls, key, sizeof(T))) return offset;
        }
        return {};
    }
    bool setMenuValue(std::uintptr_t object, const char* key, int value, bool flag = false) {
        const auto cls = classOf(object);
        const auto table = inheritedProperty<Name>(cls, "TableName");
        const auto index = inheritedProperty<int>(cls, "RowIndex");
        const auto column = findName(key);
        if (!table || !index || column.index < 0) return false;
        const auto tableName = read<Name>(object + *table);
        const auto row = read<int>(object + *index);
        if (!tableName || tableName->index < 0 || !row || *row < 0 || *row >= 65536) return false;
        const auto data = objectProperty(objectProperty(object, "Shell"), "DataStore");
        if (objectName(classOf(data)) != "GFxDataStore_X") return false;
        CountParams countArgs{*tableName, -1};
        if (!callOn(data, "GetRowCount", countArgs, sizeof(countArgs)) || *row >= countArgs.value) return false;
        IntParams args{*tableName, *row, column, value};
        return callOn(data, flag ? "SetBoolValue" : "SetIntValue", args, sizeof(args));
    }
    void styleCrateRarity(std::uintptr_t view, std::uint32_t hash) {
        const auto tile = crateRarityTiles_.find(hash);
        if (!careerPreviewHash_ || tile == crateRarityTiles_.end() || !offline() || !mainMenu_) return;
        // Product icons can complete while the new preview is opening and
        // before MenuStack reports it as the top view.
        const auto cls = classOf(view);
        const auto table = inheritedProperty<Name>(cls, "TableName");
        const auto index = inheritedProperty<int>(cls, "RowIndex");
        const auto row = index ? read<int>(view + *index) : std::nullopt;
        const auto binding = table ? read<Name>(view + *table) : std::nullopt;
        const auto data = objectProperty(objectProperty(view, "Shell"), "DataStore");
        if (!binding || !row || *row < 0 || objectName(classOf(data)) != "GFxDataStore_X") return;
        static constexpr const wchar_t* labels[] = {L"", L"Uncommon Drop", L"Rare Drop", L"Very Rare Drop",
            L"Import Drop", L"Exotic Drop", L"Black Market Drop"};
        if (tile->second < 1 || tile->second >= static_cast<int>(std::size(labels))) return;
        const std::wstring label(labels[tile->second]);
        const auto length = static_cast<int>(label.size() + 1);
        for (const auto* key : {"ProductLabel", "ProductLongLabel"}) {
            const auto fieldName = findName(key);
            if (fieldName.index < 0) continue;
            StringParams args{*binding, *row, fieldName, 0,
                {reinterpret_cast<std::uintptr_t>(label.c_str()), length, length}};
            callOn(data, "SetStringValue", args, sizeof(args));
        }
    }
    std::uintptr_t gfxObject(std::uintptr_t receiver, const wchar_t* member, const char* method = "GetObject") {
        if (!receiver) return 0;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; std::uintptr_t type, result; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, 0, 0};
        return callOn(receiver, method, args, sizeof(args)) ? args.result : 0;
    }
    std::uintptr_t gfxActionScriptObject(std::uintptr_t receiver, const wchar_t* method) {
        if (!receiver || objectName(classOf(receiver)) != "GFxObject") return 0;
        const auto length = static_cast<int>(std::wcslen(method) + 1);
        struct Params { Array path; std::uintptr_t result; };
        Params args{{reinterpret_cast<std::uintptr_t>(method), length, length}, 0};
        return callOn(receiver, "ActionScriptObject", args, sizeof(args)) ? args.result : 0;
    }
    std::optional<int> gfxInt(std::uintptr_t receiver, const wchar_t* member) {
        if (!receiver || objectName(classOf(receiver)) != "GFxObject") return {};
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; int result; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, 0};
        if (!callOn(receiver, "GetInt", args, offsetof(Params, result) + sizeof(args.result)) &&
            !callOn(receiver, "GetInt", args, sizeof(args))) return {};
        return args.result;
    }
    std::uintptr_t topScaleformScreen(std::uintptr_t menu, std::uintptr_t* uiMovie = nullptr,
            std::uintptr_t* screenManager = nullptr) {
        const auto shell = objectProperty(menu, "Shell");
        const auto offset = inheritedProperty<Array>(classOf(shell), "Movies");
        if (!offset) return 0;
        const auto list = read<Array>(shell + *offset);
        if (!list || !list->data || list->count < 1 || list->count > 32 || list->count > list->capacity) return 0;
        for (int i = 0; i < list->count; ++i) {
            const auto movie = read<std::uintptr_t>(list->data + i * sizeof(std::uintptr_t)).value_or(0);
            if (objectName(objectProperty(movie, "MovieInfo")) != "UIShell") continue;
            for (const auto* path : {L"_root.screenManager", L"screenManager", L"root.screenManager"}) {
                const auto manager = gfxObject(movie, path, "GetVariableObject");
                const auto screen = gfxActionScriptObject(manager, L"getTopScreen");
                if (screen) {
                    if (uiMovie) *uiMovie = movie;
                    if (screenManager) *screenManager = manager;
                    return screen;
                }
            }
        }
        return 0;
    }
    std::uint32_t clickedCrate(std::uintptr_t menu) {
        const auto inventory = gfxObject(topScaleformScreen(menu), L"premiumMenu");
        if (!inventory) {
            cvarManager->log("Overhaul crate click: inventory Scaleform object unavailable");
            return 0;
        }
        const auto cached = gfxInt(inventory, L"m_cachedContainerHashId").value_or(0);
        if (cached && cached != -1) return std::bit_cast<std::uint32_t>(cached);
        // Public fallback: accept only if the details and selected tile both reference the same product.
        const auto listView = gfxObject(inventory, L"premiumListView");
        const auto tiles = gfxObject(listView, L"tileList");
        const auto data = gfxObject(tiles, L"dataProvider");
        const auto index = gfxInt(tiles, L"selectedIndex");
        const auto details = gfxObject(inventory, L"productDetailsMovie");
        const auto product = gfxActionScriptObject(details, L"getProduct");
        const auto hash = gfxInt(product, L"hashId");
        if (!data || objectName(classOf(data)) != "GFxObject" || !index || *index < 0 || *index >= 2500 ||
            !hash || !*hash || *hash == -1) return 0;
        struct TileParams { int index, hash; };
        TileParams tile{*index, 0};
        return callOn(data, "GetElementInt", tile, sizeof(tile)) && tile.hash == *hash
            ? std::bit_cast<std::uint32_t>(*hash) : 0;
    }
    void handleCrateClick() {
        if (crateProbeHash_ || cratePreviewStateStore_ || !offline() || session().empty()) return;
        const auto stack = gameWrapper->GetMenuStack();
        const auto top = stack ? stack.GetTopMenu() : "";
        if (top != "PremiumInventoryMenuMovie" && top != "PremiumInventoryMenu") return;
        const auto hash = clickedCrate(stack.memory_address);
        if (!hash) {
            cvarManager->log("Overhaul crate click: no exact selection could be read");
            return;
        }
        armCratePreviewProbe(hash);
        if (crateProbeHash_ != hash) return;
        cvarManager->log("Overhaul crate click: matched career crate " + std::to_string(hash));
        const std::weak_ptr<int> life = life_;
        gameWrapper->SetTimeout([this, life, hash](GameWrapper*) {
            if (life.expired() || crateProbeHash_ != hash) return;
            const auto menu = gameWrapper->GetMenuStack();
            const auto current = menu ? menu.GetTopMenu() : "";
            if (offline() && session().starts_with(crateProbeSession_ + '\t') &&
                (current == "PremiumInventoryMenuMovie" || current == "PremiumInventoryMenu")) {
                if (!openCrateFromInventory(menu.memory_address, hash)) rebuildMainMenuForCrate();
            } else {
                finishCratePreview(0);
            }
        }, .05f);
    }
    static bool isCratePreviewMenu(const std::string& top) {
        return top == "PremiumContainerMenuMovie" || top == "PreviewListMenuMovie" ||
               top == "PremiumContainerMenu" || top == "PremiumContainerMenuScreen" ||
               top == "PreviewListMenu";
    }
    static std::optional<std::pair<std::size_t, int>> crateOpeningRow(
            const std::string& snapshot, std::uint32_t hash) {
        if (!hash) return {};
        std::istringstream input(snapshot);
        std::string line;
        std::getline(input, line);
        for (std::size_t index = 0; std::getline(input, line); ++index) {
            if (!line.starts_with("open-container\t")) continue;
            const auto loot = line.rfind('\t');
            if (loot == std::string::npos || line.substr(loot + 1) != "1") continue;
            const auto hashStart = line.rfind('\t', loot - 1);
            if (hashStart == std::string::npos || hashStart == 0) continue;
            const auto idStart = line.rfind('\t', hashStart - 1);
            if (idStart == std::string::npos) continue;
            std::uint32_t rowHash{};
            int product{};
            const auto* base = line.data();
            const auto id = std::from_chars(base + idStart + 1, base + hashStart, product);
            const auto parsedHash = std::from_chars(base + hashStart + 1, base + loot, rowHash);
            if (id.ec == std::errc{} && id.ptr == base + hashStart && product > 0 &&
                parsedHash.ec == std::errc{} && parsedHash.ptr == base + loot && rowHash == hash)
                return std::pair{index, product};
        }
        return {};
    }
    void findStockRarityThumbnails() {
        if (lookedForRarityThumbnails_) return;
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        auto products = items.GetAllProducts();
        if (products.Count() <= 0 || products.Count() > 40000) return;
        lookedForRarityThumbnails_ = true;
        for (int i = 0; i < products.Count(); ++i) {
            auto product = products.Get(i);
            if (!product || (product.GetID() >= 5298 && product.GetID() <= 5303)) continue;
            auto slot = product.GetSlot();
            if (!slot || slot.GetSlotIndex() != rewardItemsSlot) continue;
            const auto quality = product.GetQuality();
            if (quality < 1 || quality > 6) continue;
            const auto label = canonicalId(product.GetLabel().ToString());
            if (label.find("drop") == std::string::npos) continue;
            auto attributes = product.GetAttributes();
            bool previewOnly = false;
            for (int index = 0; index < attributes.Count(); ++index) {
                const auto attribute = attributes.Get(index);
                if (attribute && isKind(attribute.memory_address, "ProductAttribute_PreviewOnly_TA")) {
                    previewOnly = true;
                    break;
                }
            }
            const auto thumbnail = product.GetThumbnailPackageName();
            if (!previewOnly || thumbnail.empty() || canonicalId(thumbnail).starts_with("giftbox_")) continue;
            std::uint32_t hash{};
            if (callOn(product.memory_address, "GetHashID", hash, sizeof(hash)) && hash) {
                stockRarityThumbnails_.emplace(quality, hash);
                cvarManager->log("Overhaul crate: found native rarity preview " + std::to_string(quality) +
                    " in " + thumbnail);
            }
        }
        if (stockRarityThumbnails_.empty())
            cvarManager->log("Overhaul crate: historical rarity thumbnails absent from the installed product catalogue");
    }
    void supplyCareerCrateContents(std::uintptr_t drops, void* params) {
        if (originalCrateContents_ || !careerPreviewHash_ || !offline() || !params) return;
        const auto snapshot = session();
        const auto crate = crateOpeningRow(snapshot, careerPreviewHash_);
        const auto parameter = reinterpret_cast<std::uintptr_t>(params);
        const auto cls = classOf(drops);
        const auto getter = field(cls, "GetPossibleContainerDrops");
        const auto productParam = property(getter, "ProductID", 4);
        if (!crate || !productParam || read<int>(parameter + *productParam) != crate->second) return;
        const auto list = property(cls, "ContainerDropList", 16);
        const auto inner = read<std::uintptr_t>(field(cls, "ContainerDropList") + 0xC8).value_or(0);
        const auto type = read<std::uintptr_t>(inner + 0xC8).value_or(0);
        const auto stride = read<int>(inner + 0x74).value_or(0);
        const auto idOffset = property(type, "ProductID", 4);
        const auto contentsOffset = property(type, "PossibleContents", 16);
        if (!list || objectName(type) != "ContainerInfo" || !idOffset || !contentsOffset ||
            stride < 24 || stride > static_cast<int>(crateContentsRow_.size()) ||
            *idOffset + 4 > stride || *contentsOffset + 16 > stride) return;
        const auto location = drops + *list;
        const auto original = read<Array>(location);
        if (!original || original->count < 0 || original->count > 2500 ||
            original->capacity < original->count || (original->count && !original->data)) return;
        for (int i = 0; i < original->count; ++i) {
            if (read<int>(original->data + i * stride + *idOffset) == crate->second) return;
        }

        const auto prefix = "\ncrate-qualities\t" + std::to_string(crate->second) + '\t';
        const auto start = snapshot.find(prefix);
        if (start == std::string::npos) return;
        const auto end = snapshot.find('\n', start + prefix.size());
        auto qualities = snapshot.substr(start + prefix.size(),
            end == std::string::npos ? std::string::npos : end - start - prefix.size());
        if (qualities.empty() || qualities.size() > 128) return;
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        findStockRarityThumbnails();
        // Keep the installed preview-only assets when available. The physical
        // drops only supply the existing tile's rarity and label otherwise.
        std::map<int, std::uint32_t> tiles = stockRarityThumbnails_;
        for (const int id : {5298, 5299, 5300, 5301, 5302, 5303}) {
            auto product = items.GetProduct(id);
            if (!product) continue;
            std::uint32_t hash{};
            if (callOn(product.memory_address, "GetHashID", hash, sizeof(hash)) && hash)
                tiles.emplace(product.GetQuality(), hash);
        }
        std::istringstream input(qualities);
        std::wstring hashes;
        std::vector<bool> usesNativeThumbnails;
        std::string entry;
        while (std::getline(input, entry, ',')) {
            const auto colon = entry.find(':');
            if (colon == std::string::npos) return;
            int quality{}, product{};
            const auto rarity = std::from_chars(entry.data(), entry.data() + colon, quality);
            const auto item = std::from_chars(entry.data() + colon + 1, entry.data() + entry.size(), product);
            if (rarity.ec != std::errc{} || rarity.ptr != entry.data() + colon || quality < 0 || quality > 9 ||
                item.ec != std::errc{} || item.ptr != entry.data() + entry.size() || product <= 0) return;
            std::uint32_t hash{};
            if (const auto tile = tiles.find(quality); tile != tiles.end()) {
                hash = tile->second;
                crateRarityTiles_.insert_or_assign(hash, quality);
            } else {
                auto example = items.GetProduct(product);
                if (!example || !callOn(example.memory_address, "GetHashID", hash, sizeof(hash)) || !hash) return;
            }
            usesNativeThumbnails.push_back(stockRarityThumbnails_.contains(quality));
            if (!hashes.empty()) hashes += L',';
            hashes += std::to_wstring(std::bit_cast<std::int32_t>(hash));
        }
        if (hashes.empty()) return;
        crateContentsHashes_ = std::move(hashes);
        crateHasNativeThumbnail_ = std::move(usesNativeThumbnails);
        crateContentsRow_.fill(0);
        std::memcpy(crateContentsRow_.data() + *idOffset, &crate->second, sizeof(crate->second));
        const auto characters = static_cast<int>(crateContentsHashes_.size() + 1);
        const Array contents{reinterpret_cast<std::uintptr_t>(crateContentsHashes_.c_str()), characters, characters};
        std::memcpy(crateContentsRow_.data() + *contentsOffset, &contents, sizeof(contents));
        const Array oneRow{reinterpret_cast<std::uintptr_t>(crateContentsRow_.data()), 1, 1};
        if (!WriteProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(location), &oneRow, sizeof(oneRow), nullptr))
            return;
        originalCrateContents_ = original;
        crateContentsAddress_ = location;
        crateContentsCall_ = parameter;
    }
    void restoreCareerCrateContents() {
        if (!originalCrateContents_) return;
        if (!WriteProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(crateContentsAddress_),
                &*originalCrateContents_, sizeof(Array), nullptr)) return;
        originalCrateContents_.reset();
        crateContentsAddress_ = crateContentsCall_ = 0;
        if (crateContentsLogged_ != careerPreviewHash_) {
            crateContentsLogged_ = careerPreviewHash_;
            cvarManager->log("Overhaul crate: supplied local rarity tiles to the native preview");
        }
    }
    std::uintptr_t careerCrateControls(std::uintptr_t screen, std::uintptr_t movie) {
        if (const auto direct = gfxObject(screen, L"containerInfoContainer")) return direct;
        const auto view = gfxObject(screen, L"m_previewMenu");
        if (const auto nested = gfxObject(view, L"containerInfoContainer")) return nested;
        for (const auto* path : {L"projectx.core.UIMenu", L"projectx.core::UIMenu"}) {
            const auto menuClass = gfxObject(movie, path, "GetVariableObject");
            const auto active = gfxActionScriptObject(menuClass, L"getActiveMenu");
            if (const auto activeView = gfxObject(active, L"containerInfoContainer")) return activeView;
        }
        const auto active = gfxActionScriptObject(movie, L"projectx.core.UIMenu.getActiveMenu");
        if (const auto activeView = gfxObject(active, L"containerInfoContainer")) return activeView;
        // Keep the content control for this preview when focus moves to the
        // confirmation modal or to the game after the cinematic.
        if (objectName(classOf(crateUiView_)) == "GFxObject" && gfxObject(crateUiView_, L"stage"))
            return crateUiView_;
        auto focused = gfxObject(gfxObject(screen, L"stage"), L"focus");
        for (int i = 0; focused && i < 12; ++i, focused = gfxObject(focused, L"parent")) {
            if (const auto controls = gfxObject(focused, L"containerInfoContainer")) return controls;
        }
        return 0;
    }
    void setCratePreviewHidden(bool hidden) {
        auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu()) || !careerPreviewHash_) return;
        const auto screen = topScaleformScreen(stack.memory_address);
        const auto hash = gfxInt(screen, L"data").value_or(0);
        if (!hash || std::bit_cast<std::uint32_t>(hash) != careerPreviewHash_) return;
        // Keep the screen on the native stack so the stock receipt can
        // open and close normally above it.
        const bool changed = gfxSetInt(screen, L"alpha", hidden ? 0 : 1);
        if (changed) {
            gfxSetBool(screen, L"mouseChildren", !hidden);
            gfxSetBool(screen, L"tabChildren", !hidden);
            cratePreviewHidden_ = hidden;
        }
    }
    bool gfxSetObject(std::uintptr_t object, const wchar_t* member, std::uintptr_t value) {
        if (!object || !value || objectName(classOf(object)) != "GFxObject" ||
            objectName(classOf(value)) != "GFxObject") return false;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; std::uintptr_t value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, value};
        return callOn(object, "SetObject", args, sizeof(args));
    }
    bool gfxSetBool(std::uintptr_t object, const wchar_t* member, bool enabled) {
        if (!object || objectName(classOf(object)) != "GFxObject") return false;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; std::uint32_t value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, enabled ? 1u : 0u};
        return callOn(object, "SetBool", args, offsetof(Params, value) + 1) ||
            callOn(object, "SetBool", args, offsetof(Params, value) + sizeof(args.value)) ||
            callOn(object, "SetBool", args, sizeof(args));
    }
    static int crateStock(const std::string& snapshot, std::uint32_t hash, int defaultValue) {
        const auto key = "\ncrate-stock\t" + std::to_string(hash) + '\t';
        const auto start = snapshot.find(key);
        if (start == std::string::npos) return defaultValue;
        const auto* first = snapshot.data() + start + key.size();
        const auto newline = snapshot.find('\n', start + key.size());
        const auto* end = snapshot.data() + (newline == std::string::npos ? snapshot.size() : newline);
        int quantity{};
        const auto parsed = std::from_chars(first, end, quantity);
        return parsed.ec == std::errc{} && parsed.ptr == end && quantity > 0 ? quantity : defaultValue;
    }
    bool gfxSetInt(std::uintptr_t object, const wchar_t* member, int value) {
        if (!object || objectName(classOf(object)) != "GFxObject") return false;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; int value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, value};
        return callOn(object, "SetInt", args, offsetof(Params, value) + sizeof(args.value)) ||
            callOn(object, "SetInt", args, sizeof(args));
    }
    bool gfxBool(std::uintptr_t object, const wchar_t* member) {
        if (!object || objectName(classOf(object)) != "GFxObject") return false;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; std::uint32_t value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, 0};
        return (callOn(object, "GetBool", args, offsetof(Params, value) + 1) ||
            callOn(object, "GetBool", args, offsetof(Params, value) + sizeof(args.value)) ||
            callOn(object, "GetBool", args, sizeof(args))) && (args.value & 1);
    }
    std::optional<float> gfxFloat(std::uintptr_t object, const wchar_t* member) {
        if (!object || objectName(classOf(object)) != "GFxObject") return {};
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; float value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, 0};
        if (!callOn(object, "GetFloat", args, offsetof(Params, value) + sizeof(args.value)) &&
            !callOn(object, "GetFloat", args, sizeof(args))) return {};
        return args.value;
    }
    std::uintptr_t gfxElementObject(std::uintptr_t list, int index) {
        struct Params { int index; int padding; std::uintptr_t type, result; };
        Params args{index, 0, 0, 0};
        if (callOn(list, "GetElementObject", args, sizeof(args)) && args.result) return args.result;
        return gfxObject(list, std::to_wstring(index).c_str());
    }
    struct ScaleformValue {
        std::uint8_t type;
        std::uint8_t pad[3];
        int boolean;
        float number;
        int integer;
        Array stringValue;
        std::uintptr_t texture;

        static ScaleformValue text(const wchar_t* value) {
            ScaleformValue out{};
            out.type = 4;
            const auto length = static_cast<int>(std::wcslen(value) + 1);
            out.stringValue = {reinterpret_cast<std::uintptr_t>(value), length, length};
            return out;
        }
        static ScaleformValue null() {
            ScaleformValue out{};
            out.type = 1;
            return out;
        }
        static ScaleformValue flag(bool value) {
            ScaleformValue out{};
            out.type = 5;
            out.boolean = value ? 1 : 0;
            return out;
        }
        static ScaleformValue whole(int value) {
            ScaleformValue out{};
            out.type = 3;
            out.integer = value;
            return out;
        }
        static ScaleformValue real(float value) {
            ScaleformValue out{};
            out.type = 2;
            out.number = value;
            return out;
        }
    };
    static_assert(sizeof(ScaleformValue) == 40);
    bool gfxInvoke(std::uintptr_t object, const wchar_t* method, const ScaleformValue* values, int n,
            bool* boolResult = nullptr) {
        if (objectName(classOf(object)) != "GFxObject") return false;
        struct Invoke { Array method, args; ScaleformValue result; };
        static_assert(sizeof(Invoke) == 72);
        const auto fn = field(classOf(object), "Invoke");
        auto args = field(fn, "args");
        if (!args) args = field(fn, "Args");
        const auto inner = read<std::uintptr_t>(args + 0xC8).value_or(0);
        const auto type = read<std::uintptr_t>(inner + 0xC8).value_or(0);
        if (objectName(type) != "ASValue" || read<int>(inner + 0x74) != sizeof(ScaleformValue) ||
            property(type, "Type", 1) != 0 || property(type, "N", 4) != offsetof(ScaleformValue, number) ||
            property(fn, "ReturnValue", sizeof(ScaleformValue)) != offsetof(Invoke, result)) return false;
        for (int i = 0; i < n; ++i) {
            if (values[i].type == 3 && property(type, "I", 4) != offsetof(ScaleformValue, integer))
                return false;
            if (values[i].type == 4 && property(type, "S", sizeof(Array)) != offsetof(ScaleformValue, stringValue))
                return false;
        }
        const auto len = static_cast<int>(std::wcslen(method) + 1);
        Invoke params{{reinterpret_cast<std::uintptr_t>(method), len, len},
            {reinterpret_cast<std::uintptr_t>(values), n, n}, {}};
        if (!callOn(object, "Invoke", params, sizeof(params))) return false;
        if (boolResult) *boolResult = params.result.type == 5 && params.result.boolean != 0;
        return true;
    }
    bool gfxDraw(std::uintptr_t graphics, const wchar_t* method, std::initializer_list<float> numbers) {
        if (numbers.size() > 5) return false;
        std::array<ScaleformValue, 5> values{};
        auto output = values.begin();
        for (const float number : numbers) *output++ = ScaleformValue::real(number);
        return gfxInvoke(graphics, method, values.data(), static_cast<int>(numbers.size()));
    }
    void initializeCareerCrateUi(std::uint32_t hash) {
        careerPreviewHash_ = hash;
        crateContentsLogged_ = 0;
        crateUiView_ = 0;
        cratePreviewHidden_ = false;
        rarityPreviewDetached_ = false;
        crateRarityLogged_ = false;
        requestedPremiumSet_ = false;
        previewStock_ = -1;
        crateRarityTiles_.clear();
        crateHasNativeThumbnail_.clear();
        crateOpenFocused_ = false;
        previousCrateButtons_.reset();
        crateCar_ = 0;
        crateCosmetics_.clear();
        careerButtonReady_ = careerButtonMissing_ = false;
        crateRequestUntil_ = 0;
    }
    bool openCrateFromInventory(std::uintptr_t menu, std::uint32_t hash) {
        std::uintptr_t manager = 0;
        topScaleformScreen(menu, nullptr, &manager);
        if (!manager || gfxBool(manager, L"isLoadingScreens")) return false;
        const ScaleformValue args[]{ScaleformValue::text(L"PremiumContainerMenu"), ScaleformValue::text(L""),
            ScaleformValue::real(-1.f), ScaleformValue::whole(std::bit_cast<int>(hash))};
        initializeCareerCrateUi(hash);
        crateProbeObserveUntil_ = GetTickCount64() + 8000;
        directPreviewDeadline_ = GetTickCount64() + 2400;
        if (!gfxInvoke(manager, L"openScreen", args, static_cast<int>(std::size(args)))) {
            careerPreviewHash_ = 0;
            directPreviewDeadline_ = 0;
            return false;
        }
        cvarManager->log("Overhaul crate: requested the native preview directly from Reward Items");
        return true;
    }
    void styleCratePreviewTiles(std::uintptr_t contents) {
        if (!contents || crateRarityTiles_.empty()) return;
        const auto tiles = gfxObject(contents, L"tileList");
        if (tiles && !rarityPreviewDetached_) {
            // Detach the product-preview listeners, not the tile list. The
            // renderer continues to handle its ordinary hover and focus.
            gfxSetBool(contents, L"bOnlyPreviewOnClick", true);
            const ScaleformValue clear[]{ScaleformValue::null()};
            const ScaleformValue detach[]{ScaleformValue::null(), ScaleformValue::flag(false)};
            rarityPreviewDetached_ = gfxInvoke(contents, L"setActiveProductList", detach, 2) &&
                gfxInvoke(contents, L"setPreviewItem", clear, 1);
            gfxSetBool(tiles, L"mouseChildren", true);
            gfxSetBool(tiles, L"mouseEnabled", true);
        }
        gfxSetBool(gfxObject(contents, L"tintedImageContainer"), L"visible", false);
        gfxSetBool(gfxObject(gfxObject(contents, L"parent"), L"previewDetailsView"), L"visible", false);
        const auto renderers = gfxObject(tiles, L"itemRendererList");
        const auto count = gfxInt(renderers, L"length").value_or(0);
        for (int i = 0; i < std::min(count, static_cast<int>(crateHasNativeThumbnail_.size())); ++i) {
            if (crateHasNativeThumbnail_[i]) continue;
            const auto renderer = gfxElementObject(renderers, i);
            const auto thumbnail = gfxObject(renderer, L"imageLoaderContainer");
            const auto image = gfxObject(renderer, L"imageLoader");
            const auto graphics = gfxObject(thumbnail, L"graphics");
            if (!image || !graphics) continue;
            if (gfxBool(thumbnail, L"overhaulRarityDrawn")) {
                if (gfxBool(image, L"visible")) gfxSetBool(image, L"visible", false);
                continue;
            }
            const auto x = gfxFloat(image, L"x"), y = gfxFloat(image, L"y");
            const auto width = gfxFloat(image, L"width"), height = gfxFloat(image, L"height");
            if (!x || !y || !width || !height || !std::isfinite(*x) || !std::isfinite(*y) ||
                !std::isfinite(*width) || !std::isfinite(*height) ||
                *width < 16 || *height < 16 || *width > 1024 || *height > 1024) continue;
            const auto unit = std::min(*width, *height) * .32f;
            const auto cx = *x + *width * .5f, cy = *y + *height * .5f;
            const auto move = [&](float dx, float dy) {
                return gfxDraw(graphics, L"moveTo", {cx + dx * unit, cy + dy * unit});
            };
            const auto line = [&](float dx, float dy) {
                return gfxDraw(graphics, L"lineTo", {cx + dx * unit, cy + dy * unit});
            };
            // Draw the mystery marker on the existing native tile, keeping
            // the tile's own rarity border, background and selection.
            const bool icon = gfxDraw(graphics, L"clear", {}) &&
                gfxDraw(graphics, L"lineStyle", {unit * .08f, 0xDCEEFF, 1.f}) &&
                move(0.f, -.92f) && line(.78f, -.47f) && line(.78f, .43f) &&
                line(0.f, .9f) && line(-.78f, .43f) && line(-.78f, -.47f) && line(0.f, -.92f) &&
                move(-.2f, -.24f) && line(-.12f, -.35f) && line(.17f, -.35f) &&
                line(.27f, -.23f) && line(.27f, -.06f) && line(.04f, .1f) && line(.04f, .23f) &&
                move(.04f, .42f) && line(.04f, .48f);
            if (icon) {
                gfxSetBool(thumbnail, L"overhaulRarityDrawn", true);
                gfxSetBool(image, L"visible", false);
                if (!crateRarityLogged_) {
                    crateRarityLogged_ = true;
                    cvarManager->log("Overhaul crate: drew the rarity marker on the native tile");
                }
            }
        }
    }
    void updateCareerCrateButton(const std::string& snapshot) {
        if (!careerPreviewHash_ || revealSet_ || heldCrateReceipt_ || crateNoticeReceipt_) return;
        if (cratePreviewHidden_) restoreCratePreviewControls();
        if (cratePreviewHidden_) return;
        const auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu())) return;
        const auto row = crateOpeningRow(snapshot, careerPreviewHash_);
        std::uintptr_t uiMovie = 0;
        const auto screen = topScaleformScreen(stack.memory_address, &uiMovie);
        const auto hash = gfxInt(screen, L"data").value_or(0);
        if (!hash || std::bit_cast<std::uint32_t>(hash) != careerPreviewHash_) return;
        updateCrateCar();
        const auto contents = careerCrateControls(screen, uiMovie);
        if (contents) crateUiView_ = contents;
        const int stock = row ? crateStock(snapshot, careerPreviewHash_, 1) : 0;
        if (contents) styleCratePreviewTiles(contents);
        if (contents && gfxSetInt(contents, L"containerCount", stock) && stock != previewStock_) {
            previewStock_ = stock;
            cvarManager->log("Overhaul crate: native preview quantity " + std::to_string(stock));
        }
        auto button = gfxObject(contents, L"openButton");
        if (!button) button = gfxObject(gfxObject(contents, L"contentContainer"), L"openUnlockedCrateButton");
        if (!button) {
            if (row && !careerButtonMissing_) {
                careerButtonMissing_ = true;
                cvarManager->log("Overhaul crate: native Open Drop could not be resolved (view=" +
                    std::to_string(contents != 0) + ")");
            }
            return;
        }
        if (!row) {
            if (careerButtonReady_) {
                gfxSetBool(button, L"enabled", false);
                gfxSetBool(button, L"visible", false);
            }
            careerButtonReady_ = false;
            return;
        }
        // The displayed button still emits the stock MenuStack event. Keep the
        // native ownership flag untouched so its server action stays unavailable.
        const bool armed = gfxSetBool(button, L"tabEnabled", true) &&
            gfxSetBool(button, L"mouseEnabled", true) &&
            gfxSetBool(button, L"visible", true) &&
            gfxSetBool(button, L"enabled", true);
        if (armed && !careerButtonReady_) cvarManager->log("Overhaul crate: native Open Drop armed for the career");
        careerButtonReady_ = armed;
    }
    void updateCareerCrateController() {
        DWORD foregroundPid = 0;
        if (careerButtonReady_ && !cratePreviewHidden_ && !heldCrateReceipt_ &&
            !receiptGroup_ && !crateNoticeReceipt_)
            GetWindowThreadProcessId(GetForegroundWindow(), &foregroundPid);
        if (foregroundPid != GetCurrentProcessId()) {
            previousCrateButtons_.reset();
            return;
        }

        constexpr std::array<WORD, 3> bindings{XINPUT_GAMEPAD_DPAD_DOWN, XINPUT_GAMEPAD_DPAD_UP, XINPUT_GAMEPAD_A};
        WORD buttons = 0;
        XINPUT_STATE controller{};
        if (XInputGetState(0, &controller) == ERROR_SUCCESS) {
            buttons = controller.Gamepad.wButtons;
            if (controller.Gamepad.sThumbLY < -16000) buttons |= XINPUT_GAMEPAD_DPAD_DOWN;
            if (controller.Gamepad.sThumbLY > 16000) buttons |= XINPUT_GAMEPAD_DPAD_UP;
        }
        for (std::size_t i = 0; i < bindings.size(); ++i) {
            if (crateInputKeys_[i] > 0 && gameWrapper->IsKeyPressed(crateInputKeys_[i])) buttons |= bindings[i];
        }
        const WORD prior = std::exchange(previousCrateButtons_, buttons).value_or(buttons);
        const auto pressed = static_cast<WORD>(buttons & ~prior);
        const auto released = static_cast<WORD>(prior & ~buttons);
        if (!(pressed & (XINPUT_GAMEPAD_DPAD_DOWN | XINPUT_GAMEPAD_DPAD_UP)) &&
            !(released & XINPUT_GAMEPAD_A)) return;

        auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu()) || !offline()) return;
        std::uintptr_t movie = 0;
        const auto screen = topScaleformScreen(stack.memory_address, &movie);
        const auto hash = gfxInt(screen, L"data").value_or(0);
        if (!hash || std::bit_cast<std::uint32_t>(hash) != careerPreviewHash_) return;
        const auto controls = careerCrateControls(screen, movie);
        const auto preview = gfxObject(controls, L"parent");
        const auto tiles = gfxObject(controls, L"tileList");
        auto button = gfxObject(controls, L"openButton");
        if (!button) button = gfxObject(gfxObject(controls, L"contentContainer"), L"openUnlockedCrateButton");
        if (!preview || !tiles || !button || !gfxBool(button, L"enabled")) return;

        if (pressed & XINPUT_GAMEPAD_DPAD_DOWN) {
            // The stock validateFocus selects the tiles while they are
            // focusable. Yield their controller focus until Up is pressed.
            gfxSetBool(tiles, L"focusable", false);
            const auto stage = gfxObject(preview, L"stage");
            crateOpenFocused_ = gfxSetObject(preview, L"currentFocus", button);
            if (crateOpenFocused_) gfxSetObject(stage, L"focus", button);
            else gfxSetBool(tiles, L"focusable", true);
        } else if ((pressed & XINPUT_GAMEPAD_DPAD_UP) && crateOpenFocused_) {
            gfxSetBool(tiles, L"focusable", true);
            gfxSetObject(preview, L"currentFocus", tiles);
            gfxSetObject(gfxObject(preview, L"stage"), L"focus", tiles);
            crateOpenFocused_ = false;
        } else if ((released & XINPUT_GAMEPAD_A) && (crateOpenFocused_ || gfxBool(button, L"hasFocus"))) {
            handleCareerOpen();
        }
    }
    void handleCareerOpen() {
        if (!careerButtonReady_ || revealSet_ || cratePreviewHidden_ || receiptGroup_ ||
            heldCrateReceipt_ || crateNoticeReceipt_ ||
            GetTickCount64() < crateRequestUntil_ || !offline()) return;
        const auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu())) return;
        const auto screen = topScaleformScreen(stack.memory_address);
        const auto hash = gfxInt(screen, L"data").value_or(0);
        if (!hash || std::bit_cast<std::uint32_t>(hash) != careerPreviewHash_) return;
        const auto snapshot = session();
        const auto row = crateOpeningRow(snapshot, careerPreviewHash_);
        if (!row || snapshot.find("\ncrate-reveal\t") != std::string::npos) return;
        const auto owner = snapshot.substr(0, snapshot.find('\t'));
        if (sendRequest(owner, "open-container-native", row->first, std::to_string(row->second))) {
            crateRequestUntil_ = GetTickCount64() + 4000;
            cvarManager->log("Overhaul crate: forwarded native Open Drop to the career");
        }
    }
    void armCratePreviewProbe(std::uint32_t requestedHash = 0) {
        const auto snapshot = session();
        auto stack = gameWrapper->GetMenuStack();
        const auto top = stack ? stack.GetTopMenu() : "";
        if (!offline() || snapshot.empty() ||
            (top != "PremiumInventoryMenuMovie" && top != "PremiumInventoryMenu")) {
            cvarManager->log("Overhaul preview probe: open Reward Items in the offline Hub session first");
            return;
        }
        if (crateProbeHash_) return;
        crateProbeObserveUntil_ = 0;
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        auto owned = items.GetOwnedProducts();
        if (owned.IsNull() || owned.Count() < 0 || owned.Count() > 100000) return;
        auto candidates = availableCases(snapshot);
        for (int i = 0; i < owned.Count() && !candidates.empty(); ++i) {
            auto product = owned.Get(i);
            if (product) candidates.erase(product.GetProductID());
        }
        for (const auto id : candidates) {
            const auto hash = containerHashes_.find(id);
            auto product = items.GetProduct(id);
            unsigned isContainer = 0;
            if (hash == containerHashes_.end() || !hash->second ||
                (requestedHash && requestedHash != hash->second) || !product ||
                !callOn(product.memory_address, "IsContainer", isContainer, sizeof(isContainer)) ||
                !(isContainer & 1)) continue;
            crateProbeHash_ = hash->second;
            crateProbeSession_ = snapshot.substr(0, snapshot.find('	'));
            crateProbeDeadline_ = GetTickCount64() + 10000;
            cvarManager->log("Overhaul preview probe: armed crate " + product.GetLabel().ToString() +
                " for a menu-only rebuild (preview only)");
            return;
        }
        cvarManager->log("Overhaul preview probe: no projected career crate outside the native inventory");
    }
    bool writeCrateMenuState(std::uintptr_t store, const std::wstring& value) {
        if (!isKind(store, "GFxDataStore_X")) return false;
        const auto table = findName("System");
        const auto column = findName("UIState");
        if (table.index < 0 || column.index < 0) return false;
        const auto size = static_cast<int>(value.size()) + 1;
        StringParams args{table, 0, column, 0, {reinterpret_cast<std::uintptr_t>(value.c_str()), size, size}};
        return callOn(store, "SetStringValue", args, sizeof(args));
    }
    void restoreCrateMenuState() {
        const auto store = std::exchange(cratePreviewStateStore_, 0);
        if (!store) return;
        if (writeCrateMenuState(store, L"MainMenu"))
            cvarManager->log("Overhaul preview probe: restored native MainMenu UI state");
        else
            cvarManager->log("Overhaul preview probe: original UI data store is no longer available");
    }
    void rebuildMainMenuForCrate() {
        auto stack = gameWrapper->GetMenuStack();
        const auto menu = stack ? stack.memory_address : 0;
        const auto shell = objectProperty(menu, "Shell");
        const auto system = findFromMenu(menu, "System", "GFxData_System_TA");
        const auto state = inheritedProperty<Array>(classOf(system), "UIState");
        const auto store = objectProperty(shell, "DataStore");
        if (!state || !store || objectProperty(system, "Shell") != shell ||
            getText(system + *state, 64) != L"MainMenu") {
            finishCratePreview(0);
            cvarManager->log("Overhaul preview probe: MainMenu UI state could not be verified");
            return;
        }
        cratePreviewStateStore_ = store;
        if (!writeCrateMenuState(store, L"")) {
            cratePreviewStateStore_ = 0;
            finishCratePreview(0);
            cvarManager->log("Overhaul preview probe: could not signal the UI-only menu transition");
            return;
        }
        cvarManager->log("Overhaul preview probe: requested native menu rebuild without level travel");
        const std::weak_ptr<int> life = life_;
        gameWrapper->SetTimeout([this, life](GameWrapper*) {
            if (!life.expired()) restoreCrateMenuState();
        }, .15f);
    }
    void supplyCratePreview(std::uintptr_t player) {
        if (!crateProbeHash_ || crateProbePlayer_ || GetTickCount64() >= crateProbeDeadline_ ||
            !offline() || !session().starts_with(crateProbeSession_ + '	')) return;
        const auto cls = classOf(player);
        const auto fieldOffset = inheritedProperty<std::uint32_t>(cls, "ContainerToOpenId");
        if (objectName(cls) != "GFxData_LocalPlayer_TA" || !fieldOffset ||
            read<std::uint32_t>(player + *fieldOffset) != 0u) {
            cvarManager->log("Overhaul preview probe: pending crate field unavailable or already used");
            return;
        }
        const auto address = reinterpret_cast<void*>(player + *fieldOffset);
        if (!WriteProcessMemory(GetCurrentProcess(), address, &crateProbeHash_, sizeof(crateProbeHash_), nullptr)) return;
        if (!setMenuValue(player, "ContainerToOpenId", std::bit_cast<int>(crateProbeHash_))) {
            const std::uint32_t empty = 0;
            WriteProcessMemory(GetCurrentProcess(), address, &empty, sizeof(empty), nullptr);
            cvarManager->log("Overhaul preview probe: Scaleform value was unavailable");
            return;
        }
        crateProbePlayer_ = player;
        cvarManager->log("Overhaul preview probe: supplied the career hash to the native return event");
    }
    void finishCratePreview(std::uintptr_t player) {
        if (!crateProbeHash_) return;
        const auto cls = classOf(player);
        if (player && player == crateProbePlayer_ && objectName(cls) == "GFxData_LocalPlayer_TA") {
            const auto offset = inheritedProperty<std::uint32_t>(cls, "ContainerToOpenId");
            if (offset) {
                const auto value = read<std::uint32_t>(player + *offset);
                if (value == crateProbeHash_) {
                    const std::uint32_t empty = 0;
                    WriteProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(player + *offset),
                        &empty, sizeof(empty), nullptr);
                }
                if (value == 0u || value == crateProbeHash_) setMenuValue(player, "ContainerToOpenId", 0);
            }
        }
        crateProbeHash_ = 0;
        crateProbePlayer_ = 0;
        crateProbeDeadline_ = 0;
        crateProbeSession_.clear();
    }
    void captureProduct(std::uintptr_t productView) {
        const auto cls = classOf(productView);
        if (objectName(cls) != "GFxData_Products_TA") return;
        products_ = productView;
        const auto baseId = property(cls, "BaseProductID", 4);
        const auto hashId = property(cls, "HashID", 4);
        const auto slotId = property(cls, "ProductSlot", 4);
        if (!baseId || !hashId || !slotId) return;
        const auto id = read<int>(productView + *baseId);
        const auto hash = read<std::uint32_t>(productView + *hashId);
        const auto slot = read<int>(productView + *slotId);
        if (!id || !hash || !*hash || !slot) return;
        if (const auto label = property(cls, "ProductLabel", 16)) {
            productLabels_[*hash] = normalize(getText(productView + *label));
        }
        visibleItems_[*hash] = {*id, *slot};
        styleCrateRarity(productView, *hash);
        const auto purchased = careerItems_.find(*id);
        if (!offline() || careerItems_.empty()) return;
        bool otherEquipped = false;
        if (purchased == careerItems_.end()) {
            auto items = gameWrapper->GetItemsWrapper();
            if (!items) return;
            for (const auto& [careerId, careerItem] : careerItems_) {
                if (!careerItem.equipped) continue;
                auto product = items.GetProduct(careerId);
                if (!product) continue;
                auto category = product.GetSlot();
                if (category && category.GetSlotIndex() == *slot) { otherEquipped = true; break; }
            }
            if (!otherEquipped) return;
        }
        const bool equipped = purchased != careerItems_.end() && purchased->second.equipped;
        setMenuValue(productView, "bProductEquipped", equipped, true);
        setMenuValue(productView, "bProductEquipped_1", equipped, true);
        if (purchased != careerItems_.end()) setMenuValue(productView, "bIsFavorited", purchased->second.favorite, true);
    }
    std::uintptr_t productFilter(std::uintptr_t object, int mode, std::uintptr_t& type) {
        const auto prop = field(classOf(object), "Filters");
        const auto bytes = read<int>(prop + 0x74);
        const auto offset = read<int>(prop + 0x98);
        const auto count = read<int>(prop + 0x70);
        type = read<std::uintptr_t>(prop + 0xC8).value_or(0);
        if (objectName(type) != "ProductFilter" || !bytes || *bytes < 256 || *bytes > 1024 ||
            !offset || *offset < 0 || *offset > 4096 || !count || *count <= mode) return 0;
        return object + *offset + mode * *bytes;
    }
    template<typename T>
    std::vector<T> readArray(std::uintptr_t address) {
        const auto array = read<Array>(address);
        if (!array || array->count <= 0 || array->count > 65536 || array->capacity < array->count) return {};
        std::vector<T> values(array->count);
        if (!ReadProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(array->data),
            values.data(), values.size() * sizeof(T), nullptr)) return {};
        return values;
    }
    static std::set<int> availableCases(const std::string& snapshot) {
        std::set<int> ids;
        std::istringstream input(snapshot);
        std::string line;
        while (std::getline(input, line)) {
            if (!line.starts_with("open-container\t")) continue;
            const auto labelEnd = line.find('\t', 15);
            if (labelEnd == std::string::npos || labelEnd + 2 >= line.size()) continue;
            const auto idStart = labelEnd + 3;
            const auto idStop = line.find('\t', idStart);
            int id{};
            const auto end = line.data() + (idStop == std::string::npos ? line.size() : idStop);
            const auto parsed = std::from_chars(line.data() + idStart, end, id);
            if (parsed.ec == std::errc{} && parsed.ptr == end && id > 0) ids.insert(id);
        }
        return ids;
    }
    void exposeCaseProduct(std::uintptr_t productView, void* params) {
        const auto hash = read<std::uint32_t>(reinterpret_cast<std::uintptr_t>(params));
        if (!hash || !offline() || session().empty()) return;
        if (displayedCases_.contains(*hash)) {
            setMenuValue(productView, "bProductUnlocked", 1, true);
            setMenuValue(productView, "ProductQuantity", crateStock(session(), *hash, 1));
            return;
        }
        const auto view = visibleItems_.find(*hash);
        if (view == visibleItems_.end()) return;
        const auto item = careerItems_.find(view->second.id);
        if (item != careerItems_.end() && item->second.quantity > 1)
            setMenuValue(productView, "ProductQuantity", item->second.quantity);
    }
    void appendGarageProducts(std::uintptr_t filter, void* params) {
        if (!params || !testing_ || !offline() || !itemCache_) return;
        const auto snapshot = session();
        if (snapshot.empty()) return;
        const auto base = reinterpret_cast<std::uintptr_t>(params);
        const auto mode = read<std::uint8_t>(base);
        if (!mode || (*mode != 2 && *mode != 3) || (*mode == 2 && garageSlot_ < 0)) return;
        std::uintptr_t filterType = 0;
        const auto activeFilter = productFilter(filter, *mode, filterType);
        if (!activeFilter) return;
        const auto slotsOffset = property(filterType, "Slots", 16);
        const auto labelOffset = property(filterType, "Label", 16);
        if (!slotsOffset || !labelOffset) return;
        const auto slots = readArray<int>(activeFilter + *slotsOffset);
        const auto label = normalize(getText(activeFilter + *labelOffset));
        for (const auto key : {"PaintIDs", "SeriesIDs"}) {
            if (const auto offset = property(filterType, key, 16)) {
                const auto field = read<Array>(activeFilter + *offset);
                if (field && field->count > 0) return;
            }
        }
        const auto getByte = [&](const char* key) {
            const auto offset = property(filterType, key, 1);
            return offset ? read<std::uint8_t>(activeFilter + *offset).value_or(0) : 0;
        };
        const auto quality = property(filterType, "ExclusiveQualities", 16);
        const auto qualities = quality ? readArray<std::uint8_t>(activeFilter + *quality) : std::vector<std::uint8_t>{};
        const auto prohibited = property(filterType, "ProhibitedQualities", 16);
        const auto excluded = prohibited ? readArray<std::uint8_t>(activeFilter + *prohibited) : std::vector<std::uint8_t>{};
        const auto favoriteFilter = getByte("FavoritedProductFilter");
        const auto attributeList = [&](const char* key) {
            const auto offset = property(filterType, key, 16);
            return offset ? readArray<std::uintptr_t>(activeFilter + *offset) : std::vector<std::uintptr_t>{};
        };
        const auto requiredAttributes = attributeList("ExclusiveAttributes");
        const auto prohibitedAttributes = attributeList("ProhibitedAttributes");
        if (getByte("ArchivedProductFilter") == 2) return;
        const auto fn = field(classOf(filter), "FilterProducts");
        const auto resultOffset = property(fn, "ReturnValue", 16);
        const auto resultInner = read<std::uintptr_t>(field(fn, "ReturnValue") + 0xC8).value_or(0);
        if (!resultOffset || *resultOffset != 8 || read<int>(resultInner + 0x74) != 4 ||
            read<std::uint16_t>(fn + 0x146) != 24) return;
        const auto result = read<Array>(base + *resultOffset);
        const auto cacheOffset = property(classOf(itemCache_), "Products", 16);
        if (!result || !cacheOffset || result->count < 0 || result->count > 65536 ||
            result->capacity < result->count) return;
        const auto cacheAddress = itemCache_ + *cacheOffset;
        const auto previous = read<Array>(cacheAddress);
        if (!previous || (previous->data && previous->data == result->data)) return;
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        int body = -1;
        const auto teamOffset = property(classOf(garage_), "PreviewTeam", 4);
        const int team = teamOffset ? read<int>(garage_ + *teamOffset).value_or(0) : 0;
        auto loadout = items.GetCurrentLoadout(team == 1 ? 1 : 0);
        if (loadout) {
            auto loadoutSlots = loadout.GetLoadout();
            if (!loadoutSlots.IsNull() && loadoutSlots.Count() > 0) body = loadoutSlots.Get(0);
        }
        std::vector<std::pair<std::uint32_t, int>> hashes;
        for (const auto& [id, item] : careerItems_) {
            auto product = items.GetProduct(id);
            if (!product) continue;
            auto slot = product.GetSlot();
            if (!slot || (*mode == 2 && slot.GetSlotIndex() != garageSlot_)) continue;
            if (!slots.empty() && std::find(slots.begin(), slots.end(), slot.GetSlotIndex()) == slots.end()) continue;
            if (!qualities.empty() && std::find(qualities.begin(), qualities.end(), product.GetQuality()) == qualities.end()) continue;
            if (std::find(excluded.begin(), excluded.end(), product.GetQuality()) != excluded.end()) continue;
            if (favoriteFilter == 2 && !item.favorite) continue;
            if (!requiredAttributes.empty() || !prohibitedAttributes.empty()) {
                auto attributes = product.GetAttributes();
                bool matchesRequired = requiredAttributes.empty();
                bool forbidden = false;
                if (!attributes.IsNull()) for (int i = 0; i < attributes.Count(); ++i) {
                    const auto attribute = attributes.Get(i);
                    auto cls = classOf(attribute.memory_address);
                    for (unsigned depth = 0; cls && depth < 16; ++depth, cls = superOf(cls)) {
                        if (std::find(requiredAttributes.begin(), requiredAttributes.end(), cls) != requiredAttributes.end()) matchesRequired = true;
                        if (std::find(prohibitedAttributes.begin(), prohibitedAttributes.end(), cls) != prohibitedAttributes.end()) forbidden = true;
                    }
                }
                if (!matchesRequired || forbidden) continue;
            }
            auto required = product.GetRequiredProduct();
            if (*mode == 2 && required && required.GetID() != body) continue;
            std::uint32_t hash = 0;
            if (callOn(product.memory_address, "GetHashID", hash, sizeof(hash)) && hash) {
                auto normalized = normalize(fromUtf8(product.GetLabel().ToString()));
                if (!label.empty() && normalized.find(label) == std::wstring::npos &&
                    !(id == 32 && std::wstring(L"alphaboostgoldrush").find(label) != std::wstring::npos)) continue;
                productLabels_[hash] = std::move(normalized);
                hashes.emplace_back(hash, id);
            }
        }
        // Both arrays hold trivial four-byte values. Let the game's AddUniqueItem
        // resize the returned array using its own allocator, then restore the cache.
        const bool replaceContainers = *mode == 3 && casesExported_ && !containers_.empty()
            && snapshot.find("\ncontainer-view\t") != std::string::npos;
        const bool rewardItems = replaceContainers && slots.size() == 1 && slots.front() == rewardItemsSlot;
        auto& scratch = *reinterpret_cast<Array*>(cacheAddress);
        struct RestoreArray {
            Array& target;
            Array saved;
            ~RestoreArray() { target = saved; }
        } restore{scratch, *previous};
        scratch = *result;
        if (rewardItems) {
            // The native filter has already selected the Reward Items slot. Its
            // account rows have no counterpart in the career's inventory.
            scratch.count = 0;
            hashes.clear();
            displayedCases_.clear();
            for (const int id : availableCases(snapshot)) {
                const auto entry = containerHashes_.find(id);
                if (entry == containerHashes_.end()) continue;
                auto product = items.GetProduct(id);
                if (!product) continue;
                const int caseQuality = product.GetQuality();
                if (!qualities.empty() && std::find(qualities.begin(), qualities.end(), caseQuality) == qualities.end()) continue;
                if (std::find(excluded.begin(), excluded.end(), caseQuality) != excluded.end() || favoriteFilter == 2) continue;
                auto name = normalize(fromUtf8(product.GetLabel().ToString()));
                if (!label.empty() && name.find(label) == std::wstring::npos) continue;
                const auto hash = entry->second;
                productLabels_[hash] = std::move(name);
                displayedCases_.insert(hash);
                hashes.emplace_back(hash, id);
            }
            if (!loggedContainerView_) {
                loggedContainerView_ = true;
                cvarManager->log("Overhaul Reward Items: replaced the native slot with " +
                    std::to_string(hashes.size()) + " career crates");
            }
        }
        for (const auto& [hash, id] : hashes) {
            auto bits = std::bit_cast<int>(hash);
            if (callOn(itemCache_, "Add", bits, sizeof(bits))) {
                auto product = items.GetProduct(id);
                if (product) {
                    auto slot = product.GetSlot();
                    if (slot) visibleItems_[hash] = {id, slot.GetSlotIndex()};
                }
            }
        }
        if (replaceContainers && !rewardItems && scratch.count >= 0 && scratch.count <= 65536
            && (scratch.count == 0 || scratch.data)) {
            if (scratch.count) {
                auto* existingHashes = reinterpret_cast<std::uint32_t*>(scratch.data);
                const auto end = std::remove_if(existingHashes, existingHashes+scratch.count, [&](std::uint32_t hash) {
                    return containers_.contains(hash) || nativeContainerHashes_.contains(hash);
                });
                scratch.count = static_cast<int>(end-existingHashes);
            }
        }
        if (scratch.data && scratch.count >= 0 && scratch.count <= 65536) {
            auto* values = reinterpret_cast<std::uint32_t*>(scratch.data);
            const auto favorite = [&](std::uint32_t hash) {
                const auto view = visibleItems_.find(hash);
                if (view == visibleItems_.end()) return false;
                const auto item = careerItems_.find(view->second.id);
                return item != careerItems_.end() && item->second.favorite;
            };
            const auto alphabetical = getByte("SortType") == 0;
            const auto boundary = std::stable_partition(values, values + scratch.count, favorite);
            if (alphabetical) {
                const auto sortKnown = [&](std::uint32_t* first, std::uint32_t* last) {
                    std::vector<std::uint32_t*> positions;
                    std::vector<std::uint32_t> known;
                    for (auto cursor = first; cursor != last; ++cursor) {
                        if (!productLabels_.contains(*cursor)) continue;
                        positions.push_back(cursor);
                        known.push_back(*cursor);
                    }
                    std::stable_sort(known.begin(), known.end(), [&](std::uint32_t a, std::uint32_t b) {
                        return productLabels_.at(a) < productLabels_.at(b);
                    });
                    for (std::size_t i = 0; i < known.size(); ++i) *positions[i] = known[i];
                };
                sortKnown(values, boundary);
                sortKnown(boundary, values + scratch.count);
            }
        }
        *reinterpret_cast<Array*>(base + *resultOffset) = scratch;
        if (!replaceContainers && scratch.count > result->count) {
            cvarManager->log("Overhaul native garage: restored " +
                std::to_string(scratch.count - result->count) + " purchased entries to slot " + std::to_string(garageSlot_));
        }
    }
    std::optional<std::pair<int, int>> resolveCareerProduct(std::uint32_t hash, int expectedSlot = -1) {
        if (!hash) return {};
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return {};
        for (const auto& [id, item] : careerItems_) {
            auto product = items.GetProduct(id);
            if (!product) continue;
            auto slot = product.GetSlot();
            if (!slot || (expectedSlot >= 0 && slot.GetSlotIndex() != expectedSlot)) continue;
            std::uint32_t productHash = 0;
            if (callOn(product.memory_address, "GetHashID", productHash, sizeof(productHash)) && productHash == hash)
                return std::pair{id, slot.GetSlotIndex()};
        }
        return {};
    }
    void chooseItem(std::uintptr_t garage, EquipParams* args) {
        if (!args || !testing_ || !offline()) return;
        const auto value = read<EquipParams>(reinterpret_cast<std::uintptr_t>(args));
        if (!value || value->slot <= 0 || value->teamAction > 2) return;
        refreshItems(garage);
        const auto product = resolveCareerProduct(value->hash, value->slot);
        if (!product) return;
        const auto snapshot = session();
        const auto current = purchasedItems(snapshot);
        const auto purchase = current.find(product->first);
        const auto end = snapshot.find('\t');
        if (end == std::string::npos || purchase == current.end()) return;
        // Keep the offline purchase out of Rocket League's profile save.
        args->teamAction = 3;
        if (!purchase->second.equipped && !sendRequest(snapshot.substr(0, end), "equip", purchase->second.index)) return;
        garage_ = garage;
        pendingHash_ = value->hash;
        visibleItems_[value->hash] = {product->first, product->second};
        pendingUntil_ = GetTickCount64() + 4000;
        cvarManager->log("Overhaul native garage: selected career item " + std::to_string(product->first));
    }
    void applyGarageSlot(std::uintptr_t garage, int slot, std::uint32_t hash) {
        const auto array = property(classOf(garage), "GarageProductSlots", 16);
        if (!array) return;
        const auto slots = readArray<std::uintptr_t>(garage + *array);
        if (slots.size() > 128) return;
        for (auto row : slots) {
            const auto cls = classOf(row);
            if (objectName(cls) != "GFxData_GarageProductSlot_TA") continue;
            const auto offset = inheritedProperty<int>(cls, "SlotIndex");
            if (!offset || read<int>(row + *offset) != slot) continue;
            setMenuValue(row, "EquippedHashID0", std::bit_cast<int>(hash));
            setMenuValue(row, "EquippedHashID1", std::bit_cast<int>(hash));
            return;
        }
    }
    Name configuredTitle(const std::string& snapshot) {
        std::istringstream input(snapshot);
        std::string line;
        std::getline(input, line);
        while (std::getline(input, line)) {
            if (!line.starts_with("title\t")) continue;
            const auto labelEnd = line.find('\t', 6);
            if (labelEnd == std::string::npos || line.substr(labelEnd, 3) != "\t1\t") continue;
            const auto end = line.find('\t', labelEnd+3);
            const auto nativeId = line.substr(labelEnd+3, end == std::string::npos ? end : end-labelEnd-3);
            if (nativeId.empty()) return {-1, 0};
            const auto direct = findName(nativeId.c_str());
            if (direct.index >= 0) return direct;
            const auto suffix = nativeId.rfind('_');
            if (suffix == std::string::npos) return {-1, 0};
            int number = 0;
            const auto parsed = std::from_chars(nativeId.data()+suffix+1, nativeId.data()+nativeId.size(), number);
            if (parsed.ec != std::errc{} || parsed.ptr != nativeId.data()+nativeId.size() ||
                number < 0 || number > 100000) return {-1, 0};
            auto base = findName(nativeId.substr(0, suffix).c_str());
            if (base.index >= 0) base.number = number+1;
            return base;
        }
        return {-1, 0};
    }
    void syncTrainingTitle(const std::string& snapshot) {
        auto car = gameWrapper->GetLocalCar();
        if (!car) return;
        auto pri = car.GetPRI();
        if (!pri || objectName(classOf(pri.memory_address)) != "PRI_TA") return;
        auto title = configuredTitle(snapshot);
        const auto offset = property(classOf(pri.memory_address), "Title", 8);
        if (title.index >= 0 && offset) {
            const auto current = read<Name>(pri.memory_address + *offset);
            if (current && !same(*current, title)) callOn(pri.memory_address, "SetTitle", title, sizeof(title));
        }
    }
    void exportCases() {
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        auto entries = items.GetAllProducts();
        if (entries.Count() <= 0 || entries.Count() > 40000) return;
        std::map<int, std::string> containers;
        std::set<std::uint32_t> views;
        std::map<int, std::uint32_t> hashes;
        for (int index = 0; index < entries.Count(); ++index) {
            auto product = entries.Get(index);
            if (!product) continue;
            unsigned isContainer = 0;
            if (!callOn(product.memory_address, "IsContainer", isContainer, sizeof(isContainer)) ||
                !(isContainer & 1)) continue;
            auto label = product.GetLabel().ToString();
            if (label.empty() || label.size() > 240) continue;
            std::replace_if(label.begin(), label.end(), [](char ch) {
                return ch == '\r' || ch == '\n' || ch == '\t';
            }, ' ');
            std::uint32_t hash = 0;
            if (callOn(product.memory_address, "GetHashID", hash, sizeof(hash)) && hash) {
                views.insert(hash);
                hashes.emplace(product.GetID(), hash);
            }
            containers.try_emplace(product.GetID(), std::move(label));
        }
        if (containers.empty() || containers.size() > 2500) return;
        const auto file = folder_ / "overhaul-case-catalog.tsv";
        const auto temp = folder_ / "overhaul-case-catalog.tmp";
        {
            std::ofstream output(temp, std::ios::binary | std::ios::trunc);
            for (const auto& [id, label] : containers) {
                output << id << '\t' << label;
                if (const auto hash = hashes.find(id); hash != hashes.end()) output << '\t' << hash->second;
                output << '\n';
            }
            if (!output) return;
        }
        if (MoveFileExW(temp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING)) {
            auto owned = items.GetOwnedProducts();
            if (!owned.IsNull() && owned.Count() <= 100000) {
                for (int index = 0; index < owned.Count(); ++index) {
                    auto item = owned.Get(index);
                    if (!item) continue;
                    if (!containers.contains(item.GetProductID())) {
                        auto product = items.GetProduct(item.GetProductID());
                        if (!product) continue;
                        auto slot = product.GetSlot();
                        if (!slot || slot.GetSlotIndex() != 11 ||
                            normalize(fromUtf8(product.GetLabel().ToString())) != L"no1crate") continue;
                    }
                    for (auto method : {"OnlineProductHash", "OnlineProductHashV1"}) {
                        std::uint32_t hash = 0;
                        if (callOn(item.memory_address, method, hash, sizeof(hash)) && hash)
                            nativeContainerHashes_.insert(hash);
                    }
                }
            }
            containerHashes_ = std::move(hashes);
            containers_ = std::move(views);
            casesExported_ = true;
            cvarManager->log("Overhaul career inventory: catalogued " + std::to_string(containers.size()) + " containers");
        }
    }
    void exportCaseLoot(std::uintptr_t menu) {
        const auto drops = findFromMenu(menu, "ContainerDrops", "GFxData_ContainerDrops_TA");
        if (!drops) return;
        const auto cls = classOf(drops);
        const auto list = property(cls, "ContainerDropList", 16);
        const auto inner = read<std::uintptr_t>(field(cls, "ContainerDropList") + 0xC8).value_or(0);
        const auto rowClass = read<std::uintptr_t>(inner + 0xC8).value_or(0);
        const auto stride = read<int>(inner + 0x74);
        const auto idField = property(rowClass, "ProductID", 4);
        const auto contentsField = property(rowClass, "PossibleContents", 16);
        const auto set = objectProperty(drops, "ContainerDropsSet");
        if (!list || !stride || *stride < 24 || *stride > 128 || !idField || !contentsField ||
            objectName(classOf(set)) != "OnlineProductStoreSet_TA") return;
        const auto rows = read<Array>(drops + *list);
        if (!rows || !rows->data || rows->count <= 0 || rows->count > 2500 || rows->capacity < rows->count ||
            (rows->data == exportedLootTable_ && rows->count == exportedLootCount_)) return;
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        std::ostringstream result;
        std::size_t count = 0;
        std::map<std::pair<int, int>, std::uint32_t> exported;
        for (int i = 0; i < rows->count; ++i) {
            const auto row = rows->data + i * *stride;
            const auto id = read<int>(row + *idField);
            if (!id || !containerHashes_.contains(*id)) continue;
            auto contents = getText(row + *contentsField, 24576);
            for (auto& c : contents) if (c == L',' || c == L';' || c == L'|') c = L' ';
            std::wistringstream hashes(contents);
            long long signedHash{};
            while (hashes >> signedHash) {
                if (signedHash < INT32_MIN || signedHash > UINT32_MAX || !signedHash) continue;
                struct Lookup { std::uint32_t hash, padding; std::uintptr_t product; };
                Lookup lookup{static_cast<std::uint32_t>(signedHash), 0, 0};
                if (!callOn(set, "FindProductFromHash", lookup, sizeof(lookup)) || !lookup.product) continue;
                const auto idOffset = inheritedProperty<int>(classOf(lookup.product), "ProductID");
                if (!idOffset) continue;
                const auto productId = read<int>(lookup.product + *idOffset);
                if (!productId || *productId <= 0 || containerHashes_.contains(*productId)) continue;
                auto product = items.GetProduct(*productId);
                if (!product) continue;
                auto slot = product.GetSlot();
                if (!slot || slot.GetSlotIndex() == rewardItemsSlot) continue;
                std::uint8_t quality = 0;
                if (!callOn(lookup.product, "GetQuality", quality, sizeof(quality)) || quality > 9) continue;
                auto label = product.GetLabel().ToString();
                if (label.empty() || label.size() > 240 ||
                    !exported.emplace(std::pair{*id, *productId}, lookup.hash).second) continue;
                std::replace_if(label.begin(), label.end(), [](char c) { return c == '\r' || c == '\n' || c == '\t'; }, ' ');
                result << *id << '\t' << *productId << '\t' << int(quality) << '\t' << slot.GetSlotIndex() << '\t' << label << '\n';
                if (++count >= 30000) return;
            }
        }
        if (!count) return;
        const auto temp = folder_ / "overhaul-case-loot.tmp";
        const auto file = folder_ / "overhaul-case-loot.tsv";
        {
            std::ofstream output(temp, std::ios::binary | std::ios::trunc);
            output << result.str();
            if (!output) return;
        }
        if (MoveFileExW(temp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING)) {
            rewardHashes_ = std::move(exported);
            exportedLootTable_ = rows->data;
            exportedLootCount_ = rows->count;
            cvarManager->log("Overhaul inventory: exported " + std::to_string(count) + " crate rewards from Rocket League");
        }
    }
    void rebindMenu() {
        auto stack = gameWrapper->GetMenuStack();
        const auto anchor = stack ? stack.memory_address : 0;
        const auto shell = objectProperty(anchor, "Shell");
        if (!shell) return;
        if (shell != menuShell_) {
            clearRows();
            clearItems();
            menuShell_ = shell;
            lastCaller_ = garage_ = previewActor_ = refreshedTitleCaller_ = 0;
            products_ = localPlayer_ = 0;
            profileOpen_ = garageMenuOpen_ = false;
            exportedLootTable_ = 0;
            exportedLootCount_ = 0;
            cvarManager->log("Overhaul native garage and titles: bound the current menu shell");
        }
        if (casesExported_ && GetTickCount64() >= nextCaseExport_) {
            nextCaseExport_ = GetTickCount64() + 10000;
            exportCaseLoot(anchor);
        }
        auto titles = findFromMenu(anchor);
        if (!titles && titleClass_ && !lastCaller_) {
            const auto store = objectProperty(shell, "DataStore");
            if (objectName(classOf(store)) == "GFxDataStore_X" &&
                objectName(titleClass_) == "GFxData_PlayerTitles_TA") {
                struct RowLookup { std::uintptr_t cls; int row, padding; std::uintptr_t result; };
                RowLookup args{titleClass_, 0, 0, 0};
                if (callOn(store, "GetObject", args, sizeof(args)) &&
                    classOf(args.result) == titleClass_) titles = args.result;
            }
        }
        if (titles) {
            if (caller_ && titles != caller_) clearRows();
            lastCaller_ = titles;
        }
        if (const auto garage = findFromMenu(anchor, "Garage", "GFxData_Garage_TA")) {
            const auto actor = objectProperty(garage, "PreviewActor");
            if (garage != garage_ || actor != previewActor_) {
                garage_ = garage;
                previewActor_ = actor;
                previewPending_ = actor != 0;
                refreshItems(garage);
            }
        }
    }
    std::uintptr_t crateWorld() {
        auto controller = gameWrapper->GetPlayerController();
        if (controller) {
            const auto world = controller.GetWorldInfo();
            if (world) return world.memory_address;
        }
        const auto shell = objectProperty(mainMenu_, "Shell");
        const auto actor = objectProperty(objectProperty(shell, "Player"), "Actor");
        return objectProperty(actor, "WorldInfo");
    }
    std::uintptr_t largeObjectProperty(std::uintptr_t owner, const char* key) {
        auto cls = classOf(owner);
        for (unsigned depth = 0; cls && depth < 16; ++depth, cls = superOf(cls)) {
            const auto member = field(cls, key);
            if (!member || read<int>(member + 0x74) != sizeof(std::uintptr_t)) continue;
            const auto offset = read<int>(member + 0x98);
            if (offset && *offset >= 0 && *offset <= 32768)
                return read<std::uintptr_t>(owner + *offset).value_or(0);
        }
        return 0;
    }
    std::uintptr_t premiumPreviewSet() {
        const auto world = crateWorld();
        const auto game = largeObjectProperty(world, "Game");
        if (isKind(game, "GameInfo_GFxMenu_TA")) {
            const auto set = largeObjectProperty(game, "PremiumPreviewSet");
            if (isKind(set, "PremiumGaragePreviewSet_TA")) return set;
        }
        if (world && world == observedPremiumWorld_ && isKind(observedPremiumSet_, "PremiumGaragePreviewSet_TA"))
            return observedPremiumSet_;
        if (careerPreviewHash_ && mainMenu_ && !requestedPremiumSet_) {
            requestedPremiumSet_ = true;
            const auto seq = findFromMenu(mainMenu_, "MenuSequence", "GFxData_MenuSequence_TA");
            if (seq && isKind(game, "GameInfo_GFxMenu_TA")) {
                int unused = 0;
                callOn(mainMenu_, "SetPreviewBaseLoadout", unused, 0);
            }
            if (world && world == observedPremiumWorld_ && isKind(observedPremiumSet_, "PremiumGaragePreviewSet_TA"))
                return observedPremiumSet_;
            cvarManager->log("Overhaul crate: native scene lookup (world=" + objectName(classOf(world)) +
                ", game=" + objectName(classOf(game)) + ")");
        }
        return 0;
    }
    void updateCrateCar() {
        if ((revealSet_ && revealDeadline_) || !offline() || !careerPreviewHash_) return;
        const auto set = premiumPreviewSet();
        const auto actor = objectProperty(set, "CurrentCar");
        if (!isKind(actor, "CarPreviewActor_TA")) return;
        const auto garageActor = objectProperty(garage_, "PreviewActor");
        const auto source = objectName(classOf(garageActor)) == "CarPreviewActor_TA" ? garageActor : actor;
        const auto offset = inheritedProperty<std::array<unsigned char, 64>>(classOf(source), "Loadout");
        if (!offset) return;
        struct Loadout { Array products; std::uint8_t settings[32]; Array instances; };
        static_assert(sizeof(Loadout) == 64);
        const auto base = read<Loadout>(source + *offset);
        if (!base) return;
        auto products = readArray<int>(source + *offset);
        auto instances = readArray<ProductInstanceID>(source + *offset + offsetof(Loadout, instances));
        if (products.empty() || products.size() > 128 || instances.size() > products.size() ||
            static_cast<int>(instances.size()) != base->instances.count) return;
        for (auto index = instances.size(); index < products.size(); ++index)
            instances.push_back({0, static_cast<unsigned long long>(std::max(0, products[index]))});
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        for (const auto& [id, item] : careerItems_) {
            if (!item.equipped) continue;
            auto product = items.GetProduct(id);
            if (!product) continue;
            auto slot = product.GetSlot();
            if (!slot) continue;
            const auto index = slot.GetSlotIndex();
            if (index <= 0 || index >= static_cast<int>(products.size())) continue;
            auto required = product.GetRequiredProduct();
            if (required && required.GetID() != products.front()) continue;
            if (products[index] == id) continue;
            products[index] = id;
            instances[index] = {0, static_cast<unsigned long long>(id)};
        }
        if (auto reward = items.GetProduct(heldCrateProduct_); heldCrateProduct_ && reward) {
            auto slot = reward.GetSlot();
            const auto index = slot ? slot.GetSlotIndex() : -1;
            if (index >= 0 && index < static_cast<int>(products.size()) && index != rewardItemsSlot) {
                auto required = reward.GetRequiredProduct();
                if (!required || required.GetID() == products.front()) {
                    products[index] = heldCrateProduct_;
                    instances[index] = {0, static_cast<unsigned long long>(heldCrateProduct_)};
                }
                if (index == 0) {
                    for (std::size_t i = 1; i < products.size(); ++i) {
                        auto part = items.GetProduct(products[i]);
                        auto body = part ? part.GetRequiredProduct() : ProductWrapper(0);
                        if (body && body.GetID() != products.front()) {
                            products[i] = 0;
                            instances[i] = {};
                        }
                    }
                }
            }
        }
        const auto actualOffset = inheritedProperty<std::array<unsigned char, 64>>(classOf(actor), "Loadout");
        if (actor == crateCar_ && products == crateCosmetics_ && actualOffset &&
            readArray<int>(actor + *actualOffset) == products) return;
        const auto fn = field(classOf(set), "SetFullLoadout");
        const auto loadout = property(fn, "InLoadout", sizeof(Loadout));
        const auto slots = property(fn, "ChangedSlots", sizeof(Array));
        const auto delay = property(fn, "ActivateSlotDelay", sizeof(float));
        const auto bytes = read<std::uint16_t>(fn + 0x146).value_or(0);
        alignas(Array) unsigned char args[128]{};
        if (!loadout || !slots || !delay || bytes > sizeof(args) || *loadout != 0 ||
            *slots < static_cast<int>(sizeof(Loadout)) || *delay < *slots + static_cast<int>(sizeof(Array)) ||
            *delay + sizeof(float) > bytes) return;
        auto display = *base;
        const auto count = static_cast<int>(products.size());
        display.products = {reinterpret_cast<std::uintptr_t>(products.data()), count, count};
        display.instances = {reinterpret_cast<std::uintptr_t>(instances.data()), count, count};
        std::memcpy(args + *loadout, &display, sizeof(display));
        if (callOn(set, "SetFullLoadout", args, bytes)) {
            crateCar_ = actor;
            crateCosmetics_ = std::move(products);
            cvarManager->log("Overhaul crate: applied the career loadout to the native turntable car");
        }
    }
    void updateGaragePreview() {
        if (objectName(classOf(garage_)) != "GFxData_Garage_TA" || !offline() || applyingPreview_) return;
        if (pendingHash_) {
            const auto product = visibleItems_.find(pendingHash_);
            if (product != visibleItems_.end()) {
                const auto purchase = careerItems_.find(product->second.id);
                if (purchase != careerItems_.end() && purchase->second.equipped) {
                    pendingHash_ = 0;
                    hoverActive_ = false;
                    previewPending_ = true;
                }
            }
            if (GetTickCount64() >= pendingUntil_) pendingHash_ = 0;
        }
        if (!previewPending_) return;
        previewPending_ = false;
        const auto cls = classOf(garage_);
        const auto loadouts = property(cls, "Loadouts", 64);
        const auto team = property(cls, "PreviewTeam", 4);
        const auto type = read<std::uintptr_t>(field(cls, "Loadouts") + 0xC8).value_or(0);
        const auto preview = field(cls, "SetPreviewLoadout");
        if (!loadouts || !team || objectName(type) != "LoadoutData" ||
            property(type, "OnlineProducts", 16) != 0x30 || property(preview, "InLoadout", 64) != 0) return;
        const auto which = read<int>(garage_ + *team);
        if (!which || (*which != 0 && *which != 1)) return;
        const auto actor = objectProperty(garage_, "PreviewActor");
        if (!actor) return;
        struct PreviewLoadout { Array ids; std::uint8_t body[32]; Array instances; };
        static_assert(sizeof(PreviewLoadout) == 64);
        const auto original = read<PreviewLoadout>(garage_ + *loadouts + *which * sizeof(PreviewLoadout));
        if (!original) return;
        const auto products = readArray<int>(garage_ + *loadouts + *which * sizeof(PreviewLoadout));
        auto instances = readArray<ProductInstanceID>(garage_ + *loadouts + *which * sizeof(PreviewLoadout) + 0x30);
        if (products.empty() || products.size() > 128 || instances.size() > products.size() ||
            original->instances.count != static_cast<int>(instances.size())) return;
        for (auto index = instances.size(); index < products.size(); ++index) {
            instances.push_back({0, static_cast<unsigned long long>(std::max(0, products[index]))});
        }
        auto cosmeticIds = products;
        const auto hoverSlot = hoverActive_ ? hoveredGarageSlot_ : -1;
        if (hoverSlot >= 0 && hoverSlot < static_cast<int>(products.size())) {
            const auto offset = inheritedProperty<PreviewLoadout>(classOf(actor), "Loadout");
            if (!offset) return;
            const auto actorProducts = readArray<int>(actor + *offset);
            const auto actorInstances = readArray<ProductInstanceID>(actor + *offset + offsetof(PreviewLoadout, instances));
            if (hoverSlot >= static_cast<int>(actorProducts.size())) return;
            cosmeticIds[hoverSlot] = actorProducts[hoverSlot];
            instances[hoverSlot] = hoverSlot < static_cast<int>(actorInstances.size()) ? actorInstances[hoverSlot] :
                ProductInstanceID{0, static_cast<unsigned long long>(std::max(0, cosmeticIds[hoverSlot]))};
        }
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        for (const auto& [id, item] : careerItems_) {
            if (!item.equipped) continue;
            auto product = items.GetProduct(id);
            if (!product) continue;
            auto slot = product.GetSlot();
            if (!slot) continue;
            const auto index = slot.GetSlotIndex();
            if (index <= 0 || index == hoverSlot || index >= static_cast<int>(products.size())) continue;
            auto required = product.GetRequiredProduct();
            if (required && required.GetID() != cosmeticIds.front()) continue;
            cosmeticIds[index] = id;
            instances[index] = {0, static_cast<unsigned long long>(id)};
            std::uint32_t hash = 0;
            if (!hoverActive_ && callOn(product.memory_address, "GetHashID", hash, sizeof(hash)) && hash) {
                applyGarageSlot(garage_, index, hash);
            }
        }
        if (actor == lastPreviewActor_ && cosmeticIds == lastPreviewCosmetics_) return;
        auto display = *original;
        const auto count = static_cast<int>(products.size());
        display.ids = {reinterpret_cast<std::uintptr_t>(cosmeticIds.data()), count, count};
        display.instances = {reinterpret_cast<std::uintptr_t>(instances.data()), count, count};
        applyingPreview_ = true;
        const bool applied = callOn(garage_, "SetPreviewLoadout", display, sizeof(display));
        applyingPreview_ = false;
        if (applied) {
            lastPreviewActor_ = actor;
            lastPreviewCosmetics_ = std::move(cosmeticIds);
        }
        if (!applied && !previewFailureReported_) {
            previewFailureReported_ = true;
            cvarManager->log("Overhaul native garage: preview call layout could not be verified");
        }
    }
    int rowCount() {
        CountParams args{list_, -1};
        return call("GetRowCount", args) ? args.value : -1;
    }
    bool setCount(int count) {
        CountParams args{list_, count};
        return call("SetRowCount", args);
    }
    bool setText(int row, Name column, const std::wstring& value) {
        const auto size = static_cast<int>(value.size()) + 1;
        StringParams args{list_, row, column, 0, {reinterpret_cast<std::uintptr_t>(value.c_str()), size, size}};
        return call("SetStringValue", args);
    }
    bool setInt(Name table, int row, Name column, int value) {
        IntParams args{table, row, column, value};
        return call("SetIntValue", args);
    }
    void restoreCard() {
        const int row = mirrored_;
        mirrored_ = -1;
        if (row < 0 || !caller_ || !store_) return;
        const auto offset = property(classOf(caller_), "PlayerTitles", 16);
        if (!offset) return;
        const auto rows = read<Array>(caller_ + *offset);
        if (!rows || row >= rows->count) return;
        const auto native = definition(rows->data + 88ull * row);
        setText(row, text_, native.text);
        setInt(list_, row, color_, native.color);
        setInt(list_, row, glow_, native.glow);
    }
    void mirrorCard(int equipped) {
        if (profileOpen_ || equipped < 0 || equipped == nativeSelection_) {
            restoreCard();
            return;
        }
        const auto choice = std::find_if(added_.begin(), added_.end(), [&](const auto& row) {
            return row.row == equipped;
        });
        if (choice == added_.end() || nativeSelection_ < 0 || nativeSelection_ >= baseCount_) return;
        if (mirrored_ >= 0 && mirrored_ != nativeSelection_) restoreCard();
        mirrored_ = nativeSelection_;
        setText(mirrored_, text_, choice->label);
        setInt(list_, mirrored_, color_, choice->color);
        setInt(list_, mirrored_, glow_, choice->glow);
    }
    std::string session() {
        const auto path = folder_ / "overhaul-session.tsv";
        std::error_code error;
        const auto size = std::filesystem::file_size(path, error);
        if (error || size == 0 || size > 128 * 1024) return {};
        std::ifstream file(path, std::ios::binary);
        std::string contents{std::istreambuf_iterator<char>{file}, std::istreambuf_iterator<char>{}};
        const auto lineEnd = contents.find('\n');
        if (lineEnd == std::string::npos) return {};
        const auto header = contents.substr(0, lineEnd);
        const auto tab = header.rfind('\t');
        if (std::count(header.begin(), header.end(), '\t') != 3 ||
            header.substr(tab + 1) != std::to_string(GetCurrentProcessId())) return {};
        return contents;
    }
    static std::string layoutOf(const std::string& contents) {
        std::istringstream rows(contents);
        std::string line, result;
        std::getline(rows, line);
        result = line.substr(0, line.find('\t'));
        while (std::getline(rows, line)) {
            if (!line.starts_with("title\t")) continue;
            const auto selected = line.find('\t', 6);
            if (selected != std::string::npos && selected + 1 < line.size()) line[selected + 1] = '-';
            result += '\n';
            result += line;
        }
        return result;
    }
    static int colorValue(const std::string& value, int fallback) {
        if (value.size() != 6) return fallback;
        int color = 0;
        const auto parsed = std::from_chars(value.data(), value.data() + value.size(), color, 16);
        return parsed.ec == std::errc{} && parsed.ptr == value.data() + value.size() ? color : fallback;
    }
    std::uintptr_t findFromMenu(std::uintptr_t menu, const char* tableId = "PlayerTitles",
        const char* classId = "GFxData_PlayerTitles_TA") {
        const auto ds = objectProperty(objectProperty(menu, "Shell"), "DataStore");
        const auto cls = classOf(ds);
        if (objectName(cls) != "GFxDataStore_X") return 0;
        const auto tables = property(cls, "Tables", 16);
        const auto inner = read<std::uintptr_t>(field(cls, "Tables") + 0xC8).value_or(0);
        const auto tableType = read<std::uintptr_t>(inner + 0xC8).value_or(0);
        const auto stride = read<int>(inner + 0x74);
        const auto tableName = property(tableType, "Name", 8);
        const auto tableRows = property(tableType, "Rows", 16);
        const auto rowInner = read<std::uintptr_t>(field(tableType, "Rows") + 0xC8).value_or(0);
        const auto rowType = read<std::uintptr_t>(rowInner + 0xC8).value_or(0);
        const auto bound = property(rowType, "BoundObject", 8);
        if (!tables || !tableName || !tableRows || !bound || !stride ||
            *stride < 40 || *stride > 512 || objectName(tableType) != "GFxDataStoreTable" ||
            objectName(rowType) != "GFxDataStoreRow") return 0;
        const auto list = read<Array>(ds + *tables);
        if (!list || list->count <= 0 || list->count > 4096 || list->capacity < list->count) return 0;
        for (int i = 0; i < list->count; ++i) {
            const auto table = list->data + i * *stride;
            const auto label = read<Name>(table + *tableName);
            if (!label || name(*label) != tableId) continue;
            const auto rows = read<Array>(table + *tableRows);
            if (!rows || rows->count != 1) return 0;
            const auto object = read<std::uintptr_t>(rows->data + *bound).value_or(0);
            return objectName(classOf(object)) == classId ? object : 0;
        }
        return 0;
    }
    bool stillOwns(const CareerTitle& row) {
        std::istringstream input(session());
        std::string line;
        if (!std::getline(input, line) || !line.starts_with(token_ + '\t')) return false;
        for (std::size_t i = 0; i <= row.index; ++i) {
            if (!std::getline(input, line)) return false;
        }
        return line.starts_with(row.source);
    }
    void syncEquipped(bool force = false) {
        if (!store_ || added_.empty()) return;
        std::istringstream input(session());
        std::string line;
        if (!offline() || !std::getline(input, line) || !line.starts_with(token_ + '\t')) {
            clearRows();
            return;
        }
        int equipped = -1;
        for (std::size_t i = 0; std::getline(input, line); ++i) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            const auto match = std::find_if(added_.begin(), added_.end(), [&](const auto& title) {
                return title.index == i && (line == title.source + "1" || line.starts_with(title.source + "1\t"));
            });
            if (match != added_.end()) { equipped = match->row; break; }
        }
        if (!force && equipped == shown_) return;
        if (rowCount() == baseCount_ + inserted_ &&
            setInt(selector_, 0, selected_, profileOpen_ && equipped >= 0 ? equipped : nativeSelection_)) {
            mirrorCard(equipped);
            if (equipped >= 0 && equipped != shown_) {
                cvarManager->log("Overhaul native titles: applied Hub equipped row " + std::to_string(equipped));
            }
            shown_ = equipped;
        }
    }
    void clearRows() {
        if (store_ && objectName(classOf(store_)) == "GFxDataStore_X" && !added_.empty() &&
            rowCount() == baseCount_ + inserted_) {
            restoreCard();
            setInt(selector_, 0, selected_, nativeSelection_);
            if (inserted_) setCount(baseCount_);
        }
        caller_ = store_ = 0;
        mirrored_ = -1;
        shown_ = -2;
        inserted_ = 0;
        added_.clear();
    }
    void waitForTitles(const char* reason) {
        if (titleWaitReason_ == reason) return;
        titleWaitReason_ = reason;
        cvarManager->log("Overhaul native titles: " + titleWaitReason_);
    }
    void appendTitles(std::uintptr_t caller) {
        if (!testing_ || !offline() || !added_.empty()) return;
        const auto snapshot = session();
        std::istringstream input(snapshot);
        std::string line;
        if (!std::getline(input, line)) return;
        const auto tab = line.find('\t');
        if (tab == std::string::npos || tab == 0 || tab > 80) return;
        token_ = line.substr(0, tab);
        std::vector<CareerTitle> rows;
        for (std::size_t index = 0; rows.size() < 512 && std::getline(input, line); ++index) {
            if (!line.starts_with("title\t")) continue;
            const auto end = line.find('\t', 6);
            if (end == std::string::npos || end <= 6 || end > 262) continue;
            auto wide = fromUtf8(line.substr(6, end - 6));
            if (wide.empty()) continue;
            CareerTitle row{};
            row.index = index;
            row.label = std::move(wide);
            row.source = line.substr(0, end + 1);
            if (!line.empty() && line.back() == '\r') line.pop_back();
            if (end + 2 < line.size() && line[end + 2] == '\t') {
                std::istringstream metadata(line.substr(end + 3));
                std::string ink, glow;
                std::getline(metadata, row.nativeId, '\t');
                std::getline(metadata, ink, '\t');
                std::getline(metadata, glow);
                row.color = colorValue(ink, row.color);
                row.glow = colorValue(glow, row.glow);
            }
            rows.push_back(std::move(row));
        }
        if (rows.empty()) return waitForTitles("career snapshot has no titles");
        const auto cls = classOf(caller);
        if (objectName(cls) != "GFxData_PlayerTitles_TA") return;
        titleClass_ = cls;
        const auto array = property(cls, "PlayerTitles", 16);
        const auto selection = property(cls, "SelectedTitle", 4);
        const auto inner = read<std::uintptr_t>(field(cls, "PlayerTitles") + 0xC8).value_or(0);
        const auto type = read<std::uintptr_t>(inner + 0xC8).value_or(0);
        if (!array || !selection || objectName(type) != "PlayerTitleData" ||
            read<int>(inner + 0x74) != 88 || property(type, "Id", 8) != 0) return;
        const auto values = read<Array>(caller + *array);
        const auto native = read<int>(caller + *selection);
        if (!values || !native || *native < 0 || *native >= values->count || values->count > 4096)
            return waitForTitles("native title list or selection is not ready");
        const auto title = read<Name>(values->data + 88ull * *native);
        if (!title || title->index < 0) return;
        const std::array bindings{
            std::pair{&list_, "PlayerTitlesPlayerTitles"}, std::pair{&selector_, "PlayerTitles"},
            std::pair{&id_, "Id"}, std::pair{&text_, "Text"}, std::pair{&color_, "Color"},
            std::pair{&glow_, "GlowColor"}, std::pair{&selected_, "SelectedTitle"}
        };
        for (const auto& [binding, label] : bindings) {
            // A valid FName from the first shell stays valid across a map change.
            if (binding->index > 0 && canonicalId(name(*binding)) == canonicalId(label)) continue;
            *binding = findName(label);
            if (binding->index < 0) {
                waitForTitles((std::string("waiting for title column ") + label).c_str());
                return;
            }
        }
        store_ = objectProperty(objectProperty(caller, "Shell"), "DataStore");
        if (objectName(classOf(store_)) != "GFxDataStore_X" || rowCount() != values->count) {
            store_ = 0;
            return waitForTitles("native table does not match the current title list");
        }
        caller_ = caller;
        nativeTitle_ = *title;
        nativeSelection_ = *native;
        baseCount_ = values->count;
        std::map<std::wstring, std::vector<Definition>> catalog;
        std::map<std::string, Definition> catalogById;
        const auto addDefinition = [&](Definition entry) {
            if (entry.id.index < 0 || entry.text.empty()) return;
            catalogById.try_emplace(canonicalId(fullName(entry.id)), entry);
            auto& candidates = catalog[normalize(entry.text)];
            if (std::none_of(candidates.begin(), candidates.end(),
                [&](const auto& candidate) { return same(candidate.id, entry.id); })) {
                candidates.push_back(std::move(entry));
            }
        };
        for (int i = 0; i < baseCount_; ++i) addDefinition(definition(values->data + 88ull * i));
        const auto config = objectProperty(caller, "TitleConfig");
        const auto configClass = classOf(config);
        const auto catalogField = field(configClass, "Titles");
        const auto catalogInner = read<std::uintptr_t>(catalogField + 0xC8).value_or(0);
        const auto entriesOffset = property(configClass, "Titles", 16);
        if (entriesOffset && objectName(configClass) == "TitleConfig_X" &&
            read<std::uintptr_t>(catalogInner + 0xC8) == type && read<int>(catalogInner + 0x74) == 88) {
            const auto entries = read<Array>(config + *entriesOffset);
            if (entries && entries->count > 0 && entries->count <= 16000 && entries->capacity >= entries->count) {
                for (int i = 0; i < entries->count; ++i) {
                    addDefinition(definition(entries->data + 88ull * i));
                }
            }
        }
        exportTournamentTitles(catalogById);
        int reused = 0, builtIn = 0, unresolvedTournaments = 0;
        int synthetic = firstSyntheticId;
        auto end = std::remove_if(rows.begin(), rows.end(), [&](const auto& row) {
            if (!canonicalId(row.nativeId).starts_with("autotour_") ||
                catalogById.contains(canonicalId(row.nativeId))) return false;
            ++unresolvedTournaments;
            return true;
        });
        rows.erase(end, rows.end());
        if (unresolvedTournaments)
            cvarManager->log("Overhaul native titles: " + std::to_string(unresolvedTournaments) +
                " tournament IDs missing from the game's title catalog");
        for (auto& row : rows) {
            const auto label = normalize(row.label);
            const auto match = catalog.find(label);
            const Definition* resolved = match != catalog.end() && match->second.size() == 1
                ? &match->second.front() : nullptr;
            if (!row.nativeId.empty()) {
                if (const auto found = catalogById.find(canonicalId(row.nativeId)); found != catalogById.end()) resolved = &found->second;
            }
            if (resolved) {
                const auto& entry = *resolved;
                row.native = true;
                row.id = entry.id;
                row.color = entry.color;
                row.glow = entry.glow;
                row.label = entry.text;
                row.markup = entry.markup;
                row.icon = entry.icon;
                for (int i = 0; i < baseCount_; ++i) {
                    const auto nativeId = read<Name>(values->data + 88ull * i);
                    if (nativeId && same(*nativeId, row.id)) { row.row = i; ++reused; break; }
                }
                ++builtIn;
            } else {
                row.id = {selector_.index, ++synthetic + 1};
            }
            if (row.row < 0) row.row = baseCount_ + inserted_++;
        }
        const auto total = baseCount_ + inserted_;
        if (inserted_ && (!setCount(total) || rowCount() != total)) {
            store_ = caller_ = 0;
            inserted_ = 0;
            return;
        }
        added_ = std::move(rows);
        const auto markup = findName("MarkupFragment");
        const auto icon = findName("IconTexture");
        for (const auto& entry : added_) {
            if (entry.row < baseCount_) continue;
            const auto id = fullName(entry.id);
            if (id == "?" || !setText(entry.row, id_, std::wstring(id.begin(), id.end())) ||
                !setText(entry.row, text_, entry.native ? entry.label : L"[Career] " + entry.label) ||
                !setInt(list_, entry.row, color_, entry.color) || !setInt(list_, entry.row, glow_, entry.glow)) {
                clearRows();
                return;
            }
            if (markup.index >= 0 && !entry.markup.empty()) setText(entry.row, markup, entry.markup);
            if (icon.index >= 0 && !entry.icon.empty()) setText(entry.row, icon, entry.icon);
        }
        cvarManager->log("Overhaul native titles: " + std::to_string(builtIn) +
            " catalog titles, " + std::to_string(reused) + " existing rows, " +
            std::to_string(added_.size() - builtIn) + " custom rows");
        titleWaitReason_.clear();
        layout_ = layoutOf(snapshot);
        syncEquipped(true);
    }
    void equip(std::uintptr_t caller, Name* title) {
        if (caller != caller_ || !title || added_.empty()) return;
        const auto value = read<Name>(reinterpret_cast<std::uintptr_t>(title));
        if (!value) return;
        const auto choice = std::find_if(added_.begin(), added_.end(), [&](const auto& row) {
            return same(row.id, *value);
        });
        if (choice == added_.end()) return;
        // The native setter only receives the unchanged native title.
        *title = nativeTitle_;
        if (!testing_ || !offline() || !stillOwns(*choice)) return;
        if (sendRequest(token_, "title", choice->index)) {
            cvarManager->log("Overhaul native titles: forwarded the selection to the Hub");
        }
    }
    bool sendRequest(const std::string& owner, const char* action, std::size_t index, const std::string& argument = {}) {
        const auto temp = folder_ / "overhaul-session-native-request.tmp";
        const auto target = folder_ / "overhaul-session-request.tsv";
        {
            std::ofstream file(temp, std::ios::trunc);
            file << owner << '\t' << GetTickCount64() << '\t' << action << '\t' << index;
            if (!argument.empty()) file << '\t' << argument;
            file << '\n';
            if (!file) return false;
        }
        return MoveFileExW(temp.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING) != FALSE;
    }
    static std::optional<Receipt> firstReceipt(const std::string& snapshot) {
        std::istringstream input(snapshot);
        std::string line;
        std::getline(input, line);
        for (std::size_t index = 0; std::getline(input, line); ++index) {
            if (!line.starts_with("receipt\t")) continue;
            if (line.back() == '\r') line.pop_back();
            const auto sep = line.rfind('\t');
            const auto prev = line.rfind('\t', sep - 1);
            if (prev == std::string::npos || prev <= 8) continue;
            Receipt receipt{index, 0, 0};
            const auto a = std::from_chars(line.data() + prev + 1, line.data() + sep, receipt.number);
            const auto b = std::from_chars(line.data() + sep + 1, line.data() + line.size(), receipt.product);
            if (a.ec == std::errc{} && a.ptr == line.data() + sep && b.ec == std::errc{} &&
                b.ptr == line.data() + line.size() && receipt.number > 0 && receipt.product > 0) return receipt;
        }
        return {};
    }
    static int crateForReceipt(const std::string& snapshot, const Receipt& receipt) {
        const auto suffix = '\t' + std::to_string(receipt.number) + '\t' + std::to_string(receipt.product) + '\t';
        std::istringstream rows(snapshot);
        std::string line;
        while (std::getline(rows, line)) {
            if (!line.starts_with("crate-reveal\t")) continue;
            const auto afterLabel = line.find('\t', 13);
            if (afterLabel == std::string::npos || line.compare(afterLabel + 2, suffix.size(), suffix) != 0) continue;
            int id{};
            const auto end = line.data() + line.size();
            const auto parsed = std::from_chars(line.data() + afterLabel + 2 + suffix.size(), end, id);
            if (parsed.ec == std::errc{} && parsed.ptr == end && id > 0) return id;
        }
        return 0;
    }
    void finishCrateReveal() {
        const auto preview = revealSet_;
        const auto sequence = revealSequenceOwner_;
        revealSet_ = revealSequenceOwner_ = 0;
        revealDeadline_ = 0;
        if (!offline()) return;
        int unused = 0;
        if (objectName(classOf(preview)) == "PremiumGaragePreviewSet_TA")
            callOn(preview, "FinishReveal", unused, 0);
        if (objectName(classOf(sequence)) == "GFxData_MenuSequence_TA")
            callOn(sequence, "PopMenuSequence", revealSequenceName_, sizeof(revealSequenceName_));
        previewStock_ = -1;
    }
    std::uintptr_t transientCrateReward(std::uintptr_t drops, int product) {
        const auto fn = field(classOf(drops), "CreateTempOnlineProduct");
        if (!fn) return 0;
        const auto input = field(fn, "Data");
        const auto dataType = read<std::uintptr_t>(input + 0xC8).value_or(0);
        const auto dataBytes = read<int>(input + 0x74).value_or(0);
        const auto dataOffset = dataBytes ? property(fn, "Data", dataBytes) : std::nullopt;
        const auto outOffset = property(fn, "ReturnValue", sizeof(std::uintptr_t));
        const auto productOffset = property(dataType, "ProductID", sizeof(product));
        const auto bytes = read<std::uint16_t>(fn + 0x146).value_or(0);
        alignas(std::uintptr_t) unsigned char args[256]{};
        if (objectName(dataType) != "OnlineProductData" || !dataOffset || !outOffset || !productOffset ||
            !bytes || bytes > sizeof(args) || *dataOffset + dataBytes > *outOffset ||
            *productOffset + static_cast<int>(sizeof(product)) > dataBytes ||
            *outOffset + sizeof(std::uintptr_t) > bytes) return 0;
        std::memcpy(args + *dataOffset + *productOffset, &product, sizeof(product));
        if (!callOn(drops, "CreateTempOnlineProduct", args, bytes)) return 0;
        std::uintptr_t reward = 0;
        std::memcpy(&reward, args + *outOffset, sizeof(reward));
        return isKind(reward, "OnlineProduct_TA") ? reward : 0;
    }
    bool startCrateReveal(int crate, int product) {
        const auto blocked = [this](const char* reason) {
            if (revealBlocked_ != reason) {
                revealBlocked_ = reason;
                cvarManager->log("Overhaul crate: waiting for native reveal (" + revealBlocked_ + ")");
            }
            return false;
        };
        auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu())) return blocked("preview menu");
        const auto preview = premiumPreviewSet();
        if (!preview) return blocked("premium preview set");
        const auto car = objectProperty(preview, "CurrentCar");
        if (!car || !objectProperty(car, "TurntableActor")) return blocked("turntable car");
        const auto drops = findFromMenu(mainMenu_, "ContainerDrops", "GFxData_ContainerDrops_TA");
        const auto set = objectProperty(drops, "ContainerDropsSet");
        if (objectName(classOf(set)) != "OnlineProductStoreSet_TA") return blocked("temporary product store");
        const auto sequence = findFromMenu(mainMenu_, "MenuSequence", "GFxData_MenuSequence_TA");
        struct Sequence { Name name, owner; } setup{findName("PremiumGarage_Reveal"), findName("PreviewListReveal")};
        // The AS-only owner can be absent from the offline name table. The
        // sequence identifier is already registered by the native garage.
        if (setup.owner.index < 0) setup.owner = setup.name;
        if (!sequence || setup.name.index < 0) return blocked("garage camera sequence");
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return blocked("product catalogue");
        auto definition = items.GetProduct(product);
        if (!definition) return blocked("reward definition");
        auto slot = definition.GetSlot();
        if (!slot) return blocked("reward slot");
        struct Lookup { std::uint32_t hash, padding; std::uintptr_t product; };
        std::uintptr_t reward = 0;
        if (const auto hash = rewardHashes_.find({crate, product}); hash != rewardHashes_.end()) {
            Lookup item{hash->second, 0, 0};
            if (callOn(set, "FindProductFromHash", item, sizeof(item))) reward = item.product;
        }
        if (!reward) reward = transientCrateReward(drops, product);
        if (!reward) return blocked("temporary reward");
        const auto reveal = field(classOf(preview), "DoReveal");
        const auto rewardOffset = property(reveal, "OnlineProduct", sizeof(reward));
        const auto multiple = property(reveal, "bMultiProductDrop", 4);
        const auto bytes = read<std::uint16_t>(reveal + 0x146).value_or(0);
        alignas(std::uintptr_t) unsigned char args[24]{};
        if (!rewardOffset || *rewardOffset != 0 || !multiple || *multiple != sizeof(reward) ||
            bytes < *multiple + 4 || bytes > sizeof(args)) return blocked("reveal signature");
        std::memcpy(args + *rewardOffset, &reward, sizeof(reward));
        int unused = 0;
        if (!callOn(preview, "InitReveal", unused, 0)) return blocked("reveal initialization");
        setCratePreviewHidden(true);
        if (!callOn(preview, "SetupCarReveal", slot.memory_address, sizeof(slot.memory_address)) ||
            !callOn(sequence, "PushMenuSequence", setup, sizeof(setup)) ||
            !callOn(preview, "DoReveal", args, bytes)) {
            callOn(preview, "FinishReveal", unused, 0);
            callOn(sequence, "PopMenuSequence", setup.owner, sizeof(setup.owner));
            if (cratePreviewHidden_) setCratePreviewHidden(false);
            return blocked("native reveal call");
        }
        revealSet_ = preview;
        revealSequenceOwner_ = sequence;
        revealSequenceName_ = setup.owner;
        revealDeadline_ = GetTickCount64() + 8500;
        revealBlocked_.clear();
        cvarManager->log("Overhaul crate: started native premium garage reveal");
        return true;
    }
    bool isReceiptGroup(std::uintptr_t menu) {
        return receiptGroup_ && menu == dropMenu_ && objectProperty(menu, "ActiveGroup") == receiptGroup_;
    }
    static bool receiptCanEquip(const std::string& snapshot, int receipt) {
        return snapshot.find("\nreceipt-equip\t" + std::to_string(receipt) + '\t') != std::string::npos;
    }
    bool careerReceiptHash(std::uintptr_t owner, std::uint32_t hash, int number) {
        if (!number || !hash) return false;
        return (number == receiptNumber_ && hash == receiptHash_ && isReceiptGroup(owner)) ||
            (number == crateNoticeReceipt_ && nativeCrate_.delivered && owner == nativeCrate_.drops &&
                hash == nativeCrate_.itemHash);
    }
    void equipReceipt(std::uintptr_t owner, void* params) {
        if (!offline() || !params) return;
        const auto snapshot = session();
        const auto receipt = firstReceipt(snapshot);
        const auto hash = read<std::uint32_t>(reinterpret_cast<std::uintptr_t>(params));
        const auto native = field(classOf(owner), "EquipNow");
        if (!receipt || !hash || !careerReceiptHash(owner, *hash, receipt->number) ||
            property(native, "HashID", sizeof(*hash)) != 0) return;
        // Hash zero resolves to no product. The stock EquipProduct exits
        // before writing a profile loadout when there is no product or slot.
        *static_cast<std::uint32_t*>(params) = 0;
        const auto end = snapshot.find('\t');
        if (end == std::string::npos || !receiptCanEquip(snapshot, receipt->number)) return;
        if (!sendRequest(snapshot.substr(0, end), "equip-receipt", receipt->index)) return;
        pendingReceiptEquip_ = receipt->number;
        pendingReceiptEquipUntil_ = GetTickCount64() + 5000;
        cvarManager->log("Overhaul receipt: forwarded Equip Now to the active career preset");
    }
    void acknowledgeReceipt(std::uintptr_t menu) {
        if (!offline() || !isReceiptGroup(menu)) return;
        const auto snapshot = session();
        const auto receipt = firstReceipt(snapshot);
        const auto tokenEnd = snapshot.find('\t');
        if (receipt && receipt->number == pendingReceiptEquip_) {
            receiptGroup_ = 0;
            return;
        }
        if (receipt && receipt->number == receiptNumber_ && tokenEnd != std::string::npos &&
            sendRequest(snapshot.substr(0, tokenEnd), "receipt", receipt->index)) {
            const auto number = receipt->number;
            const std::weak_ptr<int> life = life_;
            gameWrapper->SetTimeout([this, life, number](GameWrapper*) {
                if (!life.expired() && heldCrateReceipt_ == number) releaseCrateReward();
            }, .05f);
            cvarManager->log("Overhaul purchase: acknowledged native popup " + std::to_string(receiptNumber_));
        }
        receiptGroup_ = 0;
        lastReceiptAttempt_ = GetTickCount64() + 1600;
    }
    void releaseCrateReward() {
        heldCrateReceipt_ = heldCrateProduct_ = 0;
        if (revealSet_) finishCrateReveal();
        else {
            if (nativeCrate_.started && offline()) {
                int unused = 0;
                callOn(nativeCrate_.mtx, "ProductRevealExit", unused, 0);
                const auto sequence = findFromMenu(mainMenu_, "MenuSequence", "GFxData_MenuSequence_TA");
                auto owner = findName("PreviewListReveal");
                if (owner.index >= 0) callOn(sequence, "PopMenuSequence", owner, sizeof(owner));
            }
            nativeCrate_ = {};
        }
    }
    void restoreCratePreviewControls(bool restoreVisibility = true) {
        auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu())) return;
        std::uintptr_t movie = 0;
        const auto screen = topScaleformScreen(stack.memory_address, &movie);
        const auto contents = careerCrateControls(screen, movie);
        const auto preview = gfxObject(contents, L"parent");
        if (restoreVisibility) {
            setCratePreviewHidden(false);
            if (preview) {
                crateOpenFocused_ = false;
                gfxSetBool(gfxObject(contents, L"tileList"), L"focusable", true);
                gfxSetBool(preview, L"visible", true);
                gfxSetInt(preview, L"alpha", 1);
                gfxSetBool(preview, L"mouseChildren", true);
                gfxSetBool(preview, L"tabChildren", true);
            }
        }
        if (!preview) return;
        const wchar_t state[] = L"state", normal[] = L"default";
        struct Setter { Array member, value; std::uint32_t context; };
        Setter value{{reinterpret_cast<std::uintptr_t>(state), 6, 6},
            {reinterpret_cast<std::uintptr_t>(normal), 8, 8}, 0};
        callOn(preview, "SetString", value, offsetof(Setter, context) + 1) ||
            callOn(preview, "SetString", value, offsetof(Setter, context) + sizeof(value.context)) ||
            callOn(preview, "SetString", value, sizeof(value));
    }
    void completeNativeNoticePayload(std::uintptr_t owner, void* params) {
        if (!params || !crateNoticeReceipt_ || owner != nativeCrate_.projectionOwner ||
            owner != nativeCrate_.drops || !nativeCrate_.itemHash) return;
        const auto fn = field(classOf(owner), "GetUnseenContainerDrops");
        const auto offset = property(fn, "ReturnValue", sizeof(Array));
        if (!offset || *offset != 0 || read<std::uint16_t>(fn + 0x146) != sizeof(Array)) return;
        const auto& payload = *static_cast<const Array*>(params);
        const auto hash = payload.count == 1 && payload.capacity >= 1
            ? read<std::uint32_t>(payload.data).value_or(0) : 0;
        nativeCrate_.delivered = hash == nativeCrate_.itemHash;
        crateNoticeDeadline_ = GetTickCount64() + (nativeCrate_.delivered ? 3000 : 500);
        cvarManager->log("Overhaul crate: stock GetUnseenContainerDrops returned " +
            std::to_string(payload.count) + " rows, hash " + std::to_string(hash) +
            ", expected " + std::to_string(nativeCrate_.itemHash));
    }
    void restoreCrateProjection(std::uintptr_t owner) {
        if (!owner || nativeCrate_.projectionOwner != owner) return;
        if (nativeCrate_.originalProductSet) {
            *reinterpret_cast<std::uintptr_t*>(nativeCrate_.productSetAddress) = nativeCrate_.originalProductSet;
            nativeCrate_.originalProductSet = 0;
        }
        *reinterpret_cast<Array*>(nativeCrate_.unseenAddress) = nativeCrate_.originalUnseen;
        nativeCrate_.projectionOwner = 0;
    }
    void projectCrateReward(std::uintptr_t owner, bool forReveal) {
        if (!crateNoticeReceipt_ || !offline() || !owner || nativeCrate_.projectionOwner ||
            (forReveal ? owner != nativeCrate_.mtx : owner != nativeCrate_.drops || !nativeCrate_.finishing)) return;
        const auto originalList = read<Array>(nativeCrate_.unseenAddress);
        if (!originalList || originalList->count != 0 || originalList->capacity < 0 ||
            originalList->capacity > 65536) return;
        if (forReveal) {
            const auto originalSet = read<std::uintptr_t>(nativeCrate_.productSetAddress).value_or(0);
            if (!isKind(originalSet, "OnlineProductStoreSet_TA") ||
                !isKind(nativeCrate_.set, "OnlineProductStoreSet_TA")) return;
            updateCrateCar();
            nativeCrate_.originalProductSet = originalSet;
            *reinterpret_cast<std::uintptr_t*>(nativeCrate_.productSetAddress) = nativeCrate_.set;
            nativeCrate_.started = true;
            crateNoticeDeadline_ = GetTickCount64() + 12000;
            cvarManager->log("Overhaul crate: stock ProductReveal resolved the local reward");
        }
        // ProductReveal needs an online instance for the scene. The notice
        // reader maps offline IDs to base product hashes using the catalogue.
        auto& projected = forReveal ? nativeCrate_.reward : nativeCrate_.noticeProduct;
        if (!forReveal) cvarManager->log("Overhaul crate: stock reveal completion requested the local reward");
        nativeCrate_.originalUnseen = *originalList;
        nativeCrate_.projectionOwner = owner;
        *reinterpret_cast<Array*>(nativeCrate_.unseenAddress) =
            {reinterpret_cast<std::uintptr_t>(&projected), 1, 1};
    }
    bool dispatchNativeCrateUnlock(const Receipt& receipt, int crate) {
        const auto stack = gameWrapper->GetMenuStack();
        if (!stack || !isCratePreviewMenu(stack.GetTopMenu())) return false;
        const auto blocked = [this](const char* reason) {
            if (revealBlocked_ != reason) {
                revealBlocked_ = reason;
                cvarManager->log("Overhaul crate: could not submit stock OnUnlock (" + revealBlocked_ + ")");
            }
            return false;
        };
        const auto hash = containerHashes_.find(crate);
        if (hash == containerHashes_.end() || hash->second != careerPreviewHash_) return blocked("crate identity");
        const auto preview = premiumPreviewSet();
        const auto car = objectProperty(preview, "CurrentCar");
        if (!preview || !car || !objectProperty(car, "TurntableActor")) return blocked("turntable");
        const auto mtx = findFromMenu(mainMenu_, "MTXGarage", "GFxData_MTXGarage_TA");
        const auto unseen = findFromMenu(mainMenu_, "MultiItemDrops", "GFxData_MultiItemDrops_TA");
        const auto binding = findFromMenu(mainMenu_, "ProductsSave", "GFxData_ProductsSave_TA");
        const auto savedProducts = objectProperty(binding, "ProxyObject");
        const auto savedData = objectProperty(objectProperty(localPlayer_, "Profile"), "SaveData");
        const auto list = inheritedProperty<Array>(classOf(savedProducts), "UnseenContainerProducts128");
        const auto setField = inheritedProperty<std::uintptr_t>(classOf(savedData), "OnlineProductSet");
        const auto original = list ? read<Array>(savedProducts + *list) : std::nullopt;
        if (!mtx || !unseen || !isKind(savedProducts, "ProductsSave_TA") || !isKind(savedData, "SaveData_TA")
            || !list || !setField || !original || original->count ||
            !isKind(objectProperty(savedData, "OnlineProductSet"), "OnlineProductStoreSet_TA"))
            return blocked("native reward state");
        const auto drops = findFromMenu(mainMenu_, "ContainerDrops", "GFxData_ContainerDrops_TA");
        const auto set = objectProperty(drops, "ContainerDropsSet");
        if (!isKind(set, "OnlineProductStoreSet_TA")) return blocked("temporary product store");
        const auto reward = transientCrateReward(drops, receipt.product);
        const auto instanceField = inheritedProperty<ProductInstanceID>(classOf(reward), "InstanceID");
        const auto instance = instanceField ? read<ProductInstanceID>(reward + *instanceField) : std::nullopt;
        std::uint32_t itemHash = 0;
        if (!instance || !callOn(reward, "OnlineProductHash", itemHash, sizeof(itemHash)) || !itemHash)
            return blocked("temporary product identity");
        struct Lookup { std::uint32_t hash, padding; std::uintptr_t product; };
        Lookup lookup{itemHash, 0, 0};
        if (!callOn(set, "FindProductFromHash", lookup, sizeof(lookup)) || !isKind(lookup.product, "OnlineProduct_TA"))
            return blocked("temporary product lookup");
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return blocked("item catalogue");
        auto product = items.GetProduct(receipt.product);
        if (!product) return blocked("reward definition");
        auto slot = product.GetSlot();
        if (!slot) return blocked("reward slot");

        std::uint32_t noticeHash = 0;
        if (!callOn(product.memory_address, "GetHashID", noticeHash, sizeof(noticeHash)) || !noticeHash)
            return blocked("reward catalogue hash");

        const auto fn = field(classOf(mtx), "OnUnlock");
        struct Notice { Array hashes, products; };
        if (property(fn, "HashIDs", sizeof(Array)) != 0 || property(fn, "ProductIDs", sizeof(Array)) != sizeof(Array) ||
            read<std::uint16_t>(fn + 0x146) != sizeof(Notice)) return blocked("OnUnlock signature");
        int unused = 0;
        if (!callOn(preview, "InitReveal", unused, 0) ||
            !callOn(preview, "SetupCarReveal", slot.memory_address, sizeof(slot.memory_address))) return blocked("stage setup");
        nativeCrate_ = {};
        nativeCrate_.mtx = mtx;
        nativeCrate_.drops = unseen;
        nativeCrate_.set = set;
        nativeCrate_.preview = preview;
        nativeCrate_.unseenAddress = savedProducts + *list;
        nativeCrate_.productSetAddress = savedData + *setField;
        nativeCrate_.reward = *instance;
        nativeCrate_.noticeProduct = ProductInstanceID{0, static_cast<unsigned long long>(receipt.product)};
        nativeCrate_.itemHash = noticeHash;
        crateNoticeReceipt_ = receipt.number;
        noticeContainerHash_ = hash->second;
        crateNoticeSeen_ = false;
        crateNoticeDeadline_ = GetTickCount64() + 6000;
        heldCrateReceipt_ = receipt.number;
        heldCrateProduct_ = receipt.product;
        updateCrateCar();
        Notice args{{reinterpret_cast<std::uintptr_t>(&itemHash), 1, 1},
            {reinterpret_cast<std::uintptr_t>(&heldCrateProduct_), 1, 1}};
        if (!callOn(mtx, "OnUnlock", args, sizeof(args))) {
            nativeCrate_ = {};
            crateNoticeReceipt_ = 0;
            releaseCrateReward();
            callOn(preview, "FinishReveal", unused, 0);
            return blocked("OnUnlock call");
        }
        cvarManager->log("Overhaul crate: submitted the saved reward to stock OnUnlock");
        return true;
    }
    bool pollCareerCrateNotice(const std::string& snapshot, const Receipt& receipt) {
        if (crateNoticeReceipt_ != receipt.number) return false;
        auto stack = gameWrapper->GetMenuStack();
        std::uintptr_t manager = 0;
        const auto screen = stack ? topScaleformScreen(stack.memory_address, nullptr, &manager) : 0;
        const auto data = gfxObject(screen, L"data");
        const auto container = gfxInt(data, L"containerHashId").value_or(0);
        const ScaleformValue request[]{ScaleformValue::text(L"UnlockMenu")};
        bool nativeNoticeOpen = false;
        gfxInvoke(manager, L"isScreenOpen", request, 1, &nativeNoticeOpen);
        if ((std::bit_cast<std::uint32_t>(container) == noticeContainerHash_ && gfxBool(data, L"bReveal")) ||
            (nativeCrate_.delivered && nativeNoticeOpen)) {
            if (!crateNoticeSeen_)
                cvarManager->log("Overhaul crate: native ScreenManager presented the reward");
            crateNoticeSeen_ = true;
            return true;
        }
        const auto top = stack ? stack.GetTopMenu() : "";
        const bool returned = isCratePreviewMenu(top) || top == "PremiumInventoryMenuMovie" ||
            top == "PremiumInventoryMenu" || top == "RootMenuMovie";
        if (crateNoticeSeen_ && !nativeNoticeOpen && returned) {
            const auto tokenEnd = snapshot.find('\t');
            if (tokenEnd == std::string::npos ||
                !sendRequest(snapshot.substr(0, tokenEnd), "receipt", receipt.index)) return true;
            crateNoticeReceipt_ = 0;
            crateNoticeSeen_ = false;
            nativeCrate_ = {};
            releaseCrateReward();
            restoreCratePreviewControls();
            lastReceiptAttempt_ = GetTickCount64() + 1600;
            return true;
        }
        if (crateNoticeSeen_ || GetTickCount64() < crateNoticeDeadline_) return true;
        crateNoticeReceipt_ = 0;
        if (nativeCrate_.started) revealReceipt_ = receipt.number;
        else {
            int unused = 0;
            if (isKind(nativeCrate_.preview, "PremiumGaragePreviewSet_TA"))
                callOn(nativeCrate_.preview, "FinishReveal", unused, 0);
            nativeCrate_ = {};
        }
        cvarManager->log("Overhaul crate: stock sequence did not present a container notice; presenting the standard receipt");
        return false;
    }
    void showPurchaseReceipt() {
        if (!offline() || !mainMenu_ || profileOpen_ || garageMenuOpen_ || GetTickCount64() < lastReceiptAttempt_) return;
        const auto snapshot = session();
        const auto receipt = firstReceipt(snapshot);
        if (pendingReceiptEquip_) {
            if (!receipt || receipt->number != pendingReceiptEquip_) {
                if (crateNoticeReceipt_ == pendingReceiptEquip_) {
                    crateNoticeReceipt_ = 0;
                    crateNoticeSeen_ = false;
                    nativeCrate_ = {};
                }
                if (heldCrateReceipt_ == pendingReceiptEquip_) releaseCrateReward();
                pendingReceiptEquip_ = 0;
                previewPending_ = true;
                crateCar_ = 0;
                updateCareerCrateButton(snapshot);
            } else if (GetTickCount64() < pendingReceiptEquipUntil_) {
                return;
            } else {
                pendingReceiptEquip_ = 0;
                lastReceiptAttempt_ = 0;
            }
        }
        if (!receipt) {
            if (heldCrateReceipt_) releaseCrateReward();
            return;
        }
        const int crate = crateForReceipt(snapshot, *receipt);
        if (revealSet_ && revealDeadline_) {
            if (GetTickCount64() < revealDeadline_) return;
            revealDeadline_ = 0;
            if (crate && revealReceipt_ == receipt->number) {
                heldCrateReceipt_ = receipt->number;
                heldCrateProduct_ = receipt->product;
                updateCrateCar();
            } else {
                finishCrateReveal();
            }
        }
        if (!crateNoticeReceipt_ && heldCrateReceipt_ == receipt->number && !receiptGroup_) updateCrateCar();
        if (crate && pollCareerCrateNotice(snapshot, *receipt)) return;
        if (crate && revealReceipt_ != receipt->number) {
            if (crateNoticeAttempted_ != receipt->number) {
                crateNoticeAttempted_ = receipt->number;
                if (dispatchNativeCrateUnlock(*receipt, crate)) return;
            }
            if (!revealReadyDeadline_) revealReadyDeadline_ = GetTickCount64() + 5500;
            if (startCrateReveal(crate, receipt->product)) {
                revealReceipt_ = receipt->number;
                revealReadyDeadline_ = 0;
                return;
            }
            if (GetTickCount64() < revealReadyDeadline_) return;
            revealReceipt_ = receipt->number;
            revealReadyDeadline_ = 0;
            cvarManager->log("Overhaul crate: native scene unavailable; presenting the saved receipt (" + revealBlocked_ + ")");
            revealBlocked_.clear();
        }
        if (!dropMenu_ || objectName(classOf(dropMenu_)) != "GFxData_MultiItemDrops_TA") {
            dropMenu_ = findFromMenu(mainMenu_, "MultiItemDrops", "GFxData_MultiItemDrops_TA");
        }
        if (!dropMenu_ || objectProperty(dropMenu_, "ActiveGroup")) return;
        const auto pending = property(classOf(dropMenu_), "PendingGroups", 16);
        const auto groups = pending ? read<Array>(dropMenu_ + *pending) : std::nullopt;
        if (!groups || groups->count != 0) return;
        auto items = gameWrapper->GetItemsWrapper();
        if (!items) return;
        auto product = items.GetProduct(receipt->product);
        if (!product) return;
        std::uint32_t hash = 0;
        if (!callOn(product.memory_address, "GetHashID", hash, sizeof(hash)) || !hash) return;
        struct DropParams { std::uintptr_t product; std::uint64_t timestamp; };
        DropParams args{product.memory_address, 0};
        lastReceiptAttempt_ = GetTickCount64() + 5000;
        if (crate) {
            setCratePreviewHidden(true);
            // PreviewListMenu disables the shell's item-drop callbacks in
            // ITEM_RECEIVED. Return its state to default before adding the
            // standard group, while leaving its UI hidden until dismissal.
            restoreCratePreviewControls(false);
        }
        queuingReceiptProduct_ = product.memory_address;
        const bool added = callOn(dropMenu_, "AddOfflineProductToGroup", args, sizeof(args));
        queuingReceiptProduct_ = 0;
        if (added) {
            receiptGroup_ = objectProperty(dropMenu_, "ActiveGroup");
            if (receiptGroup_) {
                receiptHash_ = hash;
                receiptNumber_ = receipt->number;
                if (crate && cratePreviewHidden_) {
                    heldCrateReceipt_ = receipt->number;
                    heldCrateProduct_ = receipt->product;
                }
                cvarManager->log("Overhaul purchase: queued native receipt for " + std::to_string(receipt->product));
            }
        }
        if (crate && !receiptGroup_ && cratePreviewHidden_) restoreCratePreviewControls();
    }

    bool active() {
        return GetTickCount64() < deadline_ && !gameWrapper->IsInOnlineGame()
            && !gameWrapper->GetGameEventAsServer();
    }
    std::string name(Name value) {
        if (value.index < 0 || value.index > 1000000) return "?";
        return gameWrapper->GetFNameByIndex(value.index);
    }
    std::string objectName(std::uintptr_t object) {
        const auto value = read<Name>(object + 0x48);
        return value ? name(*value) : "?";
    }
    std::uintptr_t field(std::uintptr_t owner, const std::string& wanted) {
        auto current = read<std::uintptr_t>(owner + 0x88).value_or(0);
        for (unsigned i = 0; current && i < 256; ++i) {
            if (objectName(current) == wanted) return current;
            current = read<std::uintptr_t>(current + 0x60).value_or(0);
        }
        return 0;
    }
    std::optional<int> property(std::uintptr_t owner, const char* key, int bytes) {
        const auto member = field(owner, key);
        if (!member || read<int>(member + 0x74) != bytes) return {};
        const auto offset = read<int>(member + 0x98);
        if (!offset || *offset < 0 || *offset > 4096) return {};
        return offset;
    }
    void inspect(std::uintptr_t caller, const Name* title) {
        if (!active() || reported_) return;
        const auto cls = read<std::uintptr_t>(caller + 0x50).value_or(0);
        if (objectName(cls) != "GFxData_PlayerTitles_TA") return;
        const auto selected = property(cls, "SelectedTitle", 4);
        const auto array = property(cls, "PlayerTitles", 16);
        const auto titles = field(cls, "PlayerTitles");
        const auto inner = titles ? read<std::uintptr_t>(titles + 0xC8).value_or(0) : 0;
        const auto type = inner ? read<std::uintptr_t>(inner + 0xC8).value_or(0) : 0;
        const auto stride = read<int>(inner + 0x74);
        if (!selected || !array || objectName(type) != "PlayerTitleData" ||
            !stride || *stride < 32 || *stride > 512) {
            cvarManager->log("Overhaul native title layout: reflected layout mismatch");
            reported_ = true;
            return;
        }
        const auto id = property(type, "Id", 8);
        const auto text = property(type, "Text", 16);
        const auto rows = read<Array>(caller + *array);
        const auto index = read<int>(caller + *selected);
        if (!id || !text || *id + 8 > *stride || *text + 16 > *stride ||
            !rows || rows->count <= 0 || rows->capacity < rows->count || rows->capacity > 8192 ||
            !index || *index < 0 || *index >= rows->count) return;
        const auto current = read<Name>(rows->data + (*index * *stride) + *id);
        const auto incoming = read<Name>(reinterpret_cast<std::uintptr_t>(title));
        if (!current || (incoming && (current->index != incoming->index || current->number != incoming->number))) return;
        reported_ = true;
        cvarManager->log("Overhaul native title layout: array=" + std::to_string(*array) +
            " selected=" + std::to_string(*selected) + " stride=" + std::to_string(*stride) +
            " id=" + std::to_string(*id) + " text=" + std::to_string(*text) +
            " rows=" + std::to_string(rows->count) + " capacity=" + std::to_string(rows->capacity) +
            " selection=" + name(*current));
    }
    void onLoad() override {
        folder_ = gameWrapper->GetDataFolder() / "rlcareermode";
        life_ = std::make_shared<int>(0);
        crateInputKeys_ = {gameWrapper->GetFNameIndexByString("XboxTypeS_DPad_Down"),
            gameWrapper->GetFNameIndexByString("XboxTypeS_DPad_Up"),
            gameWrapper->GetFNameIndexByString("XboxTypeS_A")};
        const std::weak_ptr<int> life = life_;
        gameWrapper->RegisterDrawable([this, life](CanvasWrapper) {
            if (life.expired() || !testing_) return;
            updateCareerCrateController();
            const auto now = GetTickCount64();
            if (now < nextPoll_) return;
            nextPoll_ = now + 400;
            const auto snapshot = session();
            if (!offline() || snapshot.empty()) {
                if (menuShell_) {
                    clearRows();
                    clearItems();
                    menuShell_ = lastCaller_ = garage_ = previewActor_ = refreshedTitleCaller_ = 0;
                    mainMenu_ = products_ = localPlayer_ = 0;
                    careerPreviewHash_ = 0;
                    crateProbeObserveUntil_ = 0;
                    careerButtonReady_ = careerButtonMissing_ = false;
                    crateRequestUntil_ = 0;
                }
                if (!snapshot.empty() && !gameWrapper->IsInOnlineGame() &&
                    (gameWrapper->IsInFreeplay() || gameWrapper->IsInCustomTraining())) {
                    syncTrainingTitle(snapshot);
                }
                return;
            }
            if (directPreviewDeadline_ && now >= directPreviewDeadline_) {
                directPreviewDeadline_ = 0;
                const auto stack = gameWrapper->GetMenuStack();
                const auto top = stack ? stack.GetTopMenu() : "";
                if (crateProbeHash_ && (top == "PremiumInventoryMenuMovie" || top == "PremiumInventoryMenu")) {
                    careerPreviewHash_ = 0;
                    rebuildMainMenuForCrate();
                } else if (crateProbeHash_) finishCratePreview(0);
            }
            if (crateProbeHash_ && now >= crateProbeDeadline_) {
                const auto stack = gameWrapper->GetMenuStack();
                finishCratePreview(findFromMenu(stack ? stack.memory_address : 0, "LocalPlayer", "GFxData_LocalPlayer_TA"));
                cvarManager->log("Overhaul preview probe: timed out waiting for the native return event");
            }
            rebindMenu();
            if (!casesExported_ && now >= nextCaseExport_) {
                nextCaseExport_ = now + 10000;
                exportCases();
            }
            const auto nextCases = availableCases(snapshot);
            if (nextCases != availableCases_) {
                availableCases_ = nextCases;
                productsDirty_ = true;
            }
            if (localPlayer_ || itemCache_) {
                refreshItems();
                if (productsDirty_ && objectName(classOf(products_)) == "GFxData_Products_TA") {
                    productsDirty_ = false;
                    int noArgs = 0;
                    callOn(products_, "OnProductsRefreshed", noArgs, 0);
                }
                updateGaragePreview();
            }
            clearLegacyItemOverride();
            updateCareerCrateButton(snapshot);
            showPurchaseReceipt();
            if (!lastCaller_ && mainMenu_) lastCaller_ = findFromMenu(mainMenu_);
            if (!lastCaller_) return;
            if (added_.empty() && refreshedTitleCaller_ != lastCaller_
                && objectName(classOf(lastCaller_)) == "GFxData_PlayerTitles_TA") {
                const auto shell = objectProperty(lastCaller_, "Shell");
                const auto player = objectProperty(shell, "Player");
                if (objectProperty(player, "Actor")) {
                    refreshedTitleCaller_ = lastCaller_;
                    int noArgs = 0;
                    if (callOn(lastCaller_, "UpdatePlayerTitles", noArgs, 0)) {
                        cvarManager->log("Overhaul native titles: refreshed titles for the current menu");
                    }
                }
            }
            if (!added_.empty() && (layoutOf(snapshot) != layout_ || rowCount() != baseCount_ + inserted_)) clearRows();
            if (added_.empty()) appendTitles(lastCaller_);
            else syncEquipped();
        });
        gameWrapper->HookEventWithCaller<ActorWrapper>(filterEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                const auto filter = read<std::uint8_t>(reinterpret_cast<std::uintptr_t>(params));
                if (filter && (*filter == 2 || *filter == 3)) refreshItems(caller.memory_address);
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(filterEvent,
            [this](ActorWrapper caller, void* params, std::string) { appendGarageProducts(caller.memory_address, params); });
        gameWrapper->HookEventWithCaller<ActorWrapper>(garageSlotEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                garage_ = caller.memory_address;
                garageSlot_ = read<int>(reinterpret_cast<std::uintptr_t>(params)).value_or(-1);
                refreshItems(garage_);
                hoverActive_ = false;
                previewPending_ = true;
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(hoverEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                if (caller.memory_address != garage_ || applyingPreview_ || !offline()) return;
                hoveredGarageSlot_ = read<int>(reinterpret_cast<std::uintptr_t>(params)).value_or(-1);
                hoverActive_ = hoveredGarageSlot_ >= 0;
                lastPreviewActor_ = 0;
                previewPending_ = true;
                updateGaragePreview();
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(clearHoverEvent,
            [this](ActorWrapper caller, void*, std::string) {
                if (caller.memory_address != garage_ || applyingPreview_ || !hoverActive_) return;
                hoverActive_ = false;
                previewPending_ = true;
                updateGaragePreview();
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(garageRemoveEvent,
            [this](ActorWrapper caller, void*, std::string) {
                if (garage_ == caller.memory_address) {
                    garage_ = 0;
                    garageSlot_ = -1;
                }
                clearItems();
                localPlayer_ = 0;
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(productLoadedEvent,
            [this](ActorWrapper caller, void* params, std::string) { exposeCaseProduct(caller.memory_address, params); });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(productDataEvent,
            [this](ActorWrapper caller, void*, std::string) { captureProduct(caller.memory_address); });
        gameWrapper->HookEventWithCaller<ActorWrapper>(favoriteEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                if (!params || !offline()) return;
                const auto address = reinterpret_cast<std::uintptr_t>(params);
                const auto hash = read<std::uint32_t>(address);
                const auto flag = read<std::uint32_t>(address + 4);
                if (!hash || !flag) return;
                refreshItems(caller.memory_address);
                const auto product = resolveCareerProduct(*hash);
                if (!product) return;
                const auto snapshot = session();
                const auto items = purchasedItems(snapshot);
                const auto item = items.find(product->first);
                const auto tokenEnd = snapshot.find('\t');
                if (item == items.end() || tokenEnd == std::string::npos) return;
                const auto save = objectProperty(caller.memory_address, "FavoriteSave");
                const auto offset = inheritedProperty<Array>(classOf(save), "HashIDs");
                if (!offset) return;
                const auto native = readArray<std::uint32_t>(save + *offset);
                *reinterpret_cast<std::uint32_t*>(address + 4) =
                    std::find(native.begin(), native.end(), *hash) != native.end() ? 1u : 0u;
                sendRequest(snapshot.substr(0, tokenEnd), "favorite", item->second.index, (*flag & 1) ? "1" : "0");
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(productRemoveEvent,
            [this](ActorWrapper caller, void*, std::string) {
                if (products_ == caller.memory_address) products_ = 0;
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(garageEquipEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                chooseItem(caller.memory_address, static_cast<EquipParams*>(params));
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(equipEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                equip(caller.memory_address, static_cast<Name*>(params));
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(equipEvent,
            [this](ActorWrapper caller, void*, std::string) {
                if (caller.memory_address == caller_) syncEquipped(true);
            });
        for (const auto event : {refreshEvent, removeEvent}) {
            gameWrapper->HookEventWithCaller<ActorWrapper>(event, [this](ActorWrapper caller, void*, std::string eventName) {
                if (caller.memory_address == caller_) clearRows();
                if (eventName == removeEvent && caller.memory_address == lastCaller_) lastCaller_ = 0;
            });
        }
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(menuEvent,
            [this](ActorWrapper menu, void* params, std::string) {
                mainMenu_ = menu.memory_address;
                const auto address = reinterpret_cast<std::uintptr_t>(params);
                const auto top = read<Name>(address + 8);
                const auto prior = read<Name>(address);
                if (top) {
                    if (offline() && (!prior || !same(*prior, *top))) {
                        lastPreviewActor_ = 0;
                        hoverActive_ = false;
                        previewPending_ = true;
                    }
                    auto label = name(*top);
                    if (!isCratePreviewMenu(label) && !crateNoticeReceipt_ && !heldCrateReceipt_ &&
                        GetTickCount64() >= crateProbeObserveUntil_) {
                        careerPreviewHash_ = 0;
                        crateUiView_ = 0;
                        cratePreviewHidden_ = false;
                        careerButtonReady_ = careerButtonMissing_ = false;
                        crateRequestUntil_ = 0;
                    }
                    if (GetTickCount64() < crateProbeObserveUntil_ && isCratePreviewMenu(label)) {
                        crateProbeObserveUntil_ = 0;
                        if (directPreviewDeadline_) {
                            directPreviewDeadline_ = 0;
                            finishCratePreview(0);
                        }
                        cvarManager->log("Overhaul preview probe: native preview screen entered (" + label + ")");
                    }
                    std::transform(label.begin(), label.end(), label.begin(), [](unsigned char c) {
                        return static_cast<char>(std::tolower(c));
                    });
                    profileOpen_ = label.find("profile") != std::string::npos || label.find("tag") != std::string::npos;
                    garageMenuOpen_ = label.find("garage") != std::string::npos || label.find("custom") != std::string::npos;
                    const bool inGarage = garageMenuOpen_ ||
                        label.find("inventory") != std::string::npos;
                    if (!inGarage) {
                        garageSlot_ = -1;
                        hoverActive_ = false;
                    }
                }
                if (!offline() || session().empty()) return;
                if (const auto titles = findFromMenu(menu.memory_address)) lastCaller_ = titles;
                if (added_.empty() && lastCaller_) appendTitles(lastCaller_);
                else syncEquipped(true);
            });
        for (const auto event : {enteredMenuEvent, mainShellEvent}) {
            gameWrapper->HookEventWithCallerPost<ActorWrapper>(event, [this](ActorWrapper menu, void*, std::string) {
                mainMenu_ = menu.memory_address;
                if (const auto titles = findFromMenu(mainMenu_)) lastCaller_ = titles;
            });
        }
        gameWrapper->HookEventWithCaller<ActorWrapper>(mainRemoveEvent,
            [this](ActorWrapper menu, void*, std::string) {
                if (mainMenu_ == menu.memory_address) {
                    mainMenu_ = 0;
                    previewActor_ = 0;
                    dropMenu_ = 0;
                    receiptGroup_ = 0;
                }
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(createRowEvent,
            [this](ActorWrapper store, void* params, std::string) {
                if (!params) return;
                const auto fn = field(classOf(store.memory_address), "CreateObject");
                const auto result = property(fn, "ReturnValue", 8);
                if (!result || *result != 16) return;
                const auto row = read<std::uintptr_t>(reinterpret_cast<std::uintptr_t>(params) + *result).value_or(0);
                const auto name = objectName(classOf(row));
                if (name == "GFxData_PlayerTitles_TA") {
                    if (lastCaller_ != row) refreshedTitleCaller_ = 0;
                    lastCaller_ = row;
                }
                if (name == "GFxData_MultiItemDrops_TA") dropMenu_ = row;
            });
        for (const auto event : {dropSeenEvent, allDropsSeenEvent}) {
            gameWrapper->HookEventWithCaller<ActorWrapper>(event,
                [this](ActorWrapper caller, void*, std::string) { acknowledgeReceipt(caller.memory_address); });
        }
        gameWrapper->HookEventWithCaller<ActorWrapper>(crateFinishedEvent,
            [this](ActorWrapper caller, void*, std::string) {
                if (nativeCrate_.started && nativeCrate_.preview == caller.memory_address)
                    nativeCrate_.finishing = true;
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(crateFinishedEvent,
            [this](ActorWrapper caller, void*, std::string) {
                if (nativeCrate_.preview == caller.memory_address) {
                    nativeCrate_.finishing = false;
                    if (nativeCrate_.started && heldCrateReceipt_) setCratePreviewHidden(true);
                }
                if (caller.memory_address == revealSet_) revealDeadline_ = GetTickCount64();
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(dropEquipEvent,
            [this](ActorWrapper caller, void* params, std::string) { equipReceipt(caller.memory_address, params); });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(dropCanEquipEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                if (!params || !offline()) return;
                const auto snapshot = session();
                const auto receipt = firstReceipt(snapshot);
                const auto hash = read<std::uint32_t>(reinterpret_cast<std::uintptr_t>(params));
                if (!receipt || !hash || !careerReceiptHash(caller.memory_address, *hash, receipt->number)) return;
                const auto offset = property(field(classOf(caller.memory_address), "CanEquipNow"), "ReturnValue", 4);
                if (offset && *offset == 4) *(static_cast<std::uint32_t*>(params) + 1) =
                    receiptCanEquip(snapshot, receipt->number) ? 1 : 0;
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(dropCanEquipProductEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                if (!queuingReceiptProduct_ || caller.memory_address != dropMenu_ || !params ||
                    read<std::uintptr_t>(reinterpret_cast<std::uintptr_t>(params)) != queuingReceiptProduct_) return;
                const auto snapshot = session();
                const auto receipt = firstReceipt(snapshot);
                const auto fn = field(classOf(caller.memory_address), "CanEquipNowByProduct");
                const auto offset = property(fn, "ReturnValue", 4);
                if (offset && *offset == 8) *(static_cast<std::uint32_t*>(params) + 2) =
                    receipt && receiptCanEquip(snapshot, receipt->number) ? 1 : 0;
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(shellEvent,
            [this](ActorWrapper caller, void*, std::string) { lastCaller_ = caller.memory_address; });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(selectedEvent,
            [this](ActorWrapper caller, void* params, std::string) {
                lastCaller_ = caller.memory_address;
                inspect(caller.memory_address, static_cast<const Name*>(params));
                if (caller.memory_address == caller_ && params && offline()) {
                    if (const auto title = read<Name>(reinterpret_cast<std::uintptr_t>(params))) {
                        nativeTitle_ = *title;
                        const auto offset = property(classOf(caller_), "SelectedTitle", 4);
                        if (offset) nativeSelection_ = read<int>(caller_ + *offset).value_or(nativeSelection_);
                    }
                    syncEquipped(true);
                } else {
                    appendTitles(caller.memory_address);
                }
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(refreshEvent,
            [this](ActorWrapper caller, void*, std::string) {
                lastCaller_ = caller.memory_address;
                inspect(caller.memory_address, nullptr);
                appendTitles(caller.memory_address);
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(tableEvent,
            [this](ActorWrapper, void* params, std::string) {
                if (mutations_ >= 25 || !active() || !params) return;
                const auto address = reinterpret_cast<std::uintptr_t>(params);
                const auto table = read<Name>(address);
                if (!table) return;
                const auto label = name(*table);
                if (label != "PlayerTitles" && label != "PlayerTitlesPlayerTitles") return;
                const auto row = read<int>(address + 8);
                const auto column = read<Name>(address + 12);
                if (!row || !column) return;
                ++mutations_;
                cvarManager->log("Overhaul native title binding: " + label + " row=" +
                    std::to_string(*row) + " column=" + name(*column));
            });
        for (const auto event : {crateSetEntered, crateBaseLoadout}) {
            gameWrapper->HookEventWithCallerPost<ActorWrapper>(event,
                [this, life](ActorWrapper caller, void*, std::string) {
                    if (life.expired() || !offline() || !isKind(caller.memory_address, "PremiumGaragePreviewSet_TA")) return;
                    observedPremiumSet_ = caller.memory_address;
                    observedPremiumWorld_ = crateWorld();
                });
        }
        for (const auto event : {nativeCrateRevealEvent, unseenCrateEvent}) {
            gameWrapper->HookEventWithCaller<ActorWrapper>(event,
                [this, life](ActorWrapper caller, void*, std::string name) {
                    if (!life.expired()) projectCrateReward(caller.memory_address, name == nativeCrateRevealEvent);
                });
            gameWrapper->HookEventWithCallerPost<ActorWrapper>(event,
                [this, life](ActorWrapper caller, void* params, std::string name) {
                    if (life.expired()) return;
                    if (name == unseenCrateEvent) completeNativeNoticePayload(caller.memory_address, params);
                    restoreCrateProjection(caller.memory_address);
                });
        }
        gameWrapper->HookEventWithCaller<ActorWrapper>(crateContentsEvent,
            [this, life](ActorWrapper caller, void* params, std::string) {
                if (!life.expired()) supplyCareerCrateContents(caller.memory_address, params);
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(crateContentsEvent,
            [this, life](ActorWrapper, void* params, std::string) {
                if (!life.expired() && crateContentsCall_ == reinterpret_cast<std::uintptr_t>(params))
                    restoreCareerCrateContents();
            });
        gameWrapper->HookEventWithCaller<ActorWrapper>(crateButtonEvent,
            [this, life](ActorWrapper, void* params, std::string) {
                if (life.expired() || !careerButtonReady_) return;
                const auto button = read<Name>(reinterpret_cast<std::uintptr_t>(params));
                if (!button || canonicalId(name(*button)) != "openunlockedcratebutton") return;
                gameWrapper->SetTimeout([this, life](GameWrapper*) {
                    if (!life.expired()) handleCareerOpen();
                }, .05f);
            });
        gameWrapper->HookEvent(crateClickEvent, [this, life](std::string) {
            if (!life.expired()) handleCrateClick();
        });
        gameWrapper->HookEventWithCaller<ActorWrapper>(cratePreviewQuery,
            [this, life](ActorWrapper caller, void*, std::string) {
                if (!life.expired()) supplyCratePreview(caller.memory_address);
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(cratePreviewClear,
            [this, life](ActorWrapper caller, void*, std::string) {
                if (!life.expired() && crateProbePlayer_ && caller.memory_address == crateProbePlayer_) {
                    cvarManager->log("Overhaul preview probe: native return flow consumed the pending crate");
                    initializeCareerCrateUi(crateProbeHash_);
                    finishCratePreview(caller.memory_address);
                    crateProbeObserveUntil_ = GetTickCount64() + 8000;
                }
            });
        cvarManager->registerNotifier("rlc_probe_crate_preview", [this, life](std::vector<std::string>) {
            if (life.expired() || crateProbeHash_ || cratePreviewStateStore_) return;
            armCratePreviewProbe();
            if (crateProbeHash_) rebuildMainMenuForCrate();
        }, "Test the native career crate preview without loading a level", PERMISSION_ALL);
        cvarManager->registerNotifier("rlc_native_title_layout", [this](std::vector<std::string>) {
            reported_ = false;
            mutations_ = 0;
            deadline_ = GetTickCount64() + 45000;
            cvarManager->log("Overhaul native title layout: open Profile > Tag and change a native title");
        }, "Reads the offline title selector layout for 45 seconds", PERMISSION_ALL);
        cvarManager->registerNotifier("rlc_native_titles", [this](std::vector<std::string> args) {
            if (args.size() == 2 && args[1] == "off") {
                testing_ = false;
                clearRows();
                clearItems();
                return;
            }
            if (!offline() || session().empty()) {
                cvarManager->log("Overhaul native titles: start an offline Hub session first");
                return;
            }
            testing_ = true;
            if (lastCaller_) appendTitles(lastCaller_);
            cvarManager->log("Overhaul native titles: automatic refresh enabled");
        }, "Tests career titles in the offline native selector. Pass off to disable.", PERMISSION_ALL);
    }
    void onUnload() override {
        testing_ = false;
        restoreCrateMenuState();
        if ((cratePreviewHidden_ || crateOpenFocused_) && offline()) restoreCratePreviewControls();
        if (crateProbeHash_ && offline()) {
            const auto stack = gameWrapper->GetMenuStack();
            finishCratePreview(findFromMenu(stack ? stack.memory_address : 0, "LocalPlayer", "GFxData_LocalPlayer_TA"));
        }
        life_.reset();
        restoreCareerCrateContents();
        gameWrapper->UnhookEventPost(crateSetEntered);
        gameWrapper->UnhookEventPost(crateBaseLoadout);
        restoreCrateProjection(nativeCrate_.projectionOwner);
        for (const auto event : {nativeCrateRevealEvent, unseenCrateEvent}) {
            gameWrapper->UnhookEvent(event);
            gameWrapper->UnhookEventPost(event);
        }
        gameWrapper->UnhookEvent(crateFinishedEvent);
        gameWrapper->UnhookEvent(crateContentsEvent);
        gameWrapper->UnhookEventPost(crateContentsEvent);
        gameWrapper->UnhookEvent(crateClickEvent);
        gameWrapper->UnhookEvent(cratePreviewQuery);
        gameWrapper->UnhookEventPost(cratePreviewClear);
        cvarManager->removeNotifier("rlc_probe_crate_preview");
        clearRows();
        clearItems();
        for (const auto event : {filterEvent, garageSlotEvent, garageRemoveEvent, garageEquipEvent, productRemoveEvent}) {
            gameWrapper->UnhookEvent(event);
        }
        gameWrapper->UnhookEventPost(productDataEvent);
        gameWrapper->UnhookEventPost(hoverEvent);
        gameWrapper->UnhookEventPost(clearHoverEvent);
        gameWrapper->UnhookEvent(favoriteEvent);
        gameWrapper->UnhookEventPost(filterEvent);
        gameWrapper->UnhookEvent(mainRemoveEvent);
        gameWrapper->UnhookEventPost(enteredMenuEvent);
        gameWrapper->UnhookEventPost(mainShellEvent);
        gameWrapper->UnhookEventPost(createRowEvent);
        gameWrapper->UnhookEvent(dropSeenEvent);
        gameWrapper->UnhookEvent(allDropsSeenEvent);
        gameWrapper->UnhookEvent(dropEquipEvent);
        gameWrapper->UnhookEventPost(dropCanEquipEvent);
        gameWrapper->UnhookEventPost(dropCanEquipProductEvent);
        gameWrapper->UnhookEvent(equipEvent);
        gameWrapper->UnhookEventPost(equipEvent);
        for (const auto event : {refreshEvent, removeEvent}) gameWrapper->UnhookEvent(event);
        gameWrapper->UnhookEventPost(menuEvent);
        gameWrapper->UnhookEventPost(shellEvent);
        gameWrapper->UnhookEventPost(selectedEvent);
        gameWrapper->UnhookEventPost(refreshEvent);
        gameWrapper->UnhookEventPost(tableEvent);
        cvarManager->removeNotifier("rlc_native_title_layout");
        cvarManager->removeNotifier("rlc_native_titles");
    }
};

BAKKESMOD_PLUGIN(NativeTitleLayout, "Overhaul Native Career Inventory", "0.9.0", 0)
