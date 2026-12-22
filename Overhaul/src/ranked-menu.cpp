#include <array>
#include "series-sim.h"
#include <bit>
#include <chrono>
#include <cmath>
#include <random>
#include <ctime>
#include <Windows.h>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <algorithm>
#include <map>
#include <set>
#include <utility>
#include <sstream>
#include <optional>
#include <string>
#include <vector>
#include "bakkesmod/plugin/bakkesmodplugin.h"
#include "bakkesmod/wrappers/MenuStackWrapper.h"

namespace {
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

class NativeCareerRanked final : public BakkesMod::Plugin::BakkesModPlugin {
    static std::string canonicalId(std::string id) {
        std::transform(id.begin(), id.end(), id.begin(),
            [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
        return id;
    }
    bool offline() {
        return !gameWrapper->IsInOnlineGame() && !gameWrapper->IsInFreeplay() &&
            !gameWrapper->IsInReplay() && !gameWrapper->GetGameEventAsServer();
    }
    // Unreal name indices live for the process. Retry misses after package loads.
    std::map<std::string,Name> resolvedNames_;
    Name findName(const char* label) {
        if(auto it=resolvedNames_.find(label);it!=resolvedNames_.end())return it->second;
        const int index = gameWrapper->GetFNameIndexByString(label);
        if(index<0 || canonicalId(gameWrapper->GetFNameByIndex(index))!=canonicalId(label))return Name{-1,0};
        return resolvedNames_.emplace(label,Name{index,0}).first->second;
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
    template<typename T>
    std::optional<int> inheritedProperty(std::uintptr_t cls, const char* key) {
        for (unsigned depth = 0; cls && depth < 16; ++depth, cls = superOf(cls)) {
            if (const auto offset = property(cls, key, sizeof(T))) return offset;
        }
        return {};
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
    bool gfxSetBool(std::uintptr_t object, const wchar_t* member, bool enabled) {
        if (!object || objectName(classOf(object)) != "GFxObject") return false;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; std::uint32_t value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, enabled ? 1u : 0u};
        return callOn(object, "SetBool", args, offsetof(Params, value) + 1) ||
            callOn(object, "SetBool", args, offsetof(Params, value) + sizeof(args.value)) ||
            callOn(object, "SetBool", args, sizeof(args));
    }
    bool gfxSetString(std::uintptr_t object, const wchar_t* member, const wchar_t* value) {
        if (objectName(classOf(object)) != "GFxObject") return false;
        const auto memberLength = static_cast<int>(std::wcslen(member)+1);
        const auto valueLength = static_cast<int>(std::wcslen(value)+1);
        struct Setter { Array member, value; std::uint32_t context; };
        Setter args{{reinterpret_cast<std::uintptr_t>(member), memberLength, memberLength},
            {reinterpret_cast<std::uintptr_t>(value), valueLength, valueLength}, 0};
        return callOn(object, "SetString", args, offsetof(Setter, context)+1) ||
            callOn(object, "SetString", args, offsetof(Setter, context)+sizeof(args.context)) ||
            callOn(object, "SetString", args, sizeof(args));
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
    float gfxFloat(std::uintptr_t object, const wchar_t* member, float fallback) {
        if (objectName(classOf(object)) != "GFxObject") return fallback;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; float value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, fallback};
        return callOn(object, "GetFloat", args, offsetof(Params, value) + sizeof(args.value)) ||
            callOn(object, "GetFloat", args, sizeof(args)) ? args.value : fallback;
    }

    bool gfxSetFloat(std::uintptr_t object, const wchar_t* member, float value) {
        if (objectName(classOf(object)) != "GFxObject") return false;
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path; float value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, value};
        return callOn(object, "SetFloat", args, offsetof(Params, value) + sizeof(args.value)) ||
            callOn(object, "SetFloat", args, sizeof(args));
    }
    std::uintptr_t gfxElementObject(std::uintptr_t list, int index) {
        struct Params { int index; int padding; std::uintptr_t type, result; };
        Params args{index, 0, 0, 0};
        if (callOn(list, "GetElementObject", args, sizeof(args)) && args.result) return args.result;
        return gfxObject(list, std::to_wstring(index).c_str());
    }
    std::uintptr_t activeNativeMenu(std::uintptr_t stack) {
        std::uintptr_t movie = 0;
        const auto screen = topScaleformScreen(stack, &movie);
        for (const auto* path : {L"projectx.core.UIMenu", L"projectx.core::UIMenu"}) {
            const auto cls = gfxObject(movie, path, "GetVariableObject");
            if (const auto view = gfxActionScriptObject(cls, L"getActiveMenu")) return view;
        }
        return screen;
    }
    std::uintptr_t boundRow(std::uintptr_t ds, const char* tableId, const char* classId, int index = 0) {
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
        const auto rowStride = read<int>(rowInner + 0x74).value_or(0);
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
            if (!rows || index < 0 || index >= rows->count || rows->capacity < rows->count ||
                (index > 0 && (rowStride < *bound + 8 || rowStride > 512))) return 0;
            const auto object = read<std::uintptr_t>(rows->data + index * rowStride + *bound).value_or(0);
            return objectName(classOf(object)) == classId ? object : 0;
        }
        return 0;
    }
    std::uintptr_t findFromMenu(std::uintptr_t menu, const char* tableId, const char* classId) {
        return boundRow(objectProperty(objectProperty(menu, "Shell"), "DataStore"), tableId, classId);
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
    std::string session() {
        const auto path = folder_ / "overhaul-session.tsv";
        std::error_code error;
        const auto size = std::filesystem::file_size(path, error);
        if (error || size == 0 || size > 128 * 1024) return {};
        std::ifstream file(path, std::ios::binary);
        // Ranked only consumes the session owner and PID.
        std::string header;
        if(!std::getline(file,header) || file.eof())return {};
        const auto tab = header.rfind('\t');
        if (std::count(header.begin(), header.end(), '\t') != 3 ||
            header.substr(tab + 1) != std::to_string(GetCurrentProcessId())) return {};
        return header;
    }
    bool sendRequest(const std::string& owner, const char* action, std::size_t index, const std::string& argument = {}) {
        const auto temp = folder_ / "overhaul-session-ranked-request.tmp";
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
            bool* boolResult = nullptr, int* intResult = nullptr) {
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
        if (intResult) {
            if (params.result.type == 3) *intResult = params.result.integer;
            else if (params.result.type == 2 && params.result.number >= -32768 && params.result.number <= 32767)
                *intResult = static_cast<int>(params.result.number);
        }
        return true;
    }

    struct Rating {
        int tier = 0, division = 0, mmr = 0, placements=10, level=0, wins=0;
        bool operator==(const Rating&) const = default;
    };
    static constexpr std::array<int, 3> playlists{13, 11, 10};
    static constexpr std::array<int, 3> displayModes{1, 2, 3};
    static constexpr auto clickEvent = "Function TAGame.GFxData_MenuTree_TA.OnChildNodeClicked";
    static constexpr auto pageEvent = "Function TAGame.GFxData_MenuTree_TA.OnPageChanged";
    static constexpr auto xpEvent = "Function TAGame.GFxData_MenuTreeNode_TA.CanShowEngagementEventType";
    static constexpr auto readyEvent = "Function TAGame.GFxData_GameEvent_TA.SetReadyToPlay";
    static constexpr auto pauseOpen = "Function TAGame.GFxData_GameEvent_TA.OnOpenMidgameMenu";
    static constexpr auto pauseClose = "Function TAGame.GFxData_GameEvent_TA.OnCloseMidgameMenu";
    static constexpr auto forfeitEvent = "Function TAGame.GFxShell_TA.VoteToForfeit";
    static constexpr std::array forfeitFlags{"bRankedMatch", "bForfeitVoteAllowed", "bCanVoteToForfeit"};
    std::uintptr_t forfeitStore_ = 0;
    std::uintptr_t pausedSeries_ = 0;
    bool simPressed_ = true;
    int simControllerKey_ = 0;
    bool queueTravelling_ = false;
    struct SimButton {
        std::uintptr_t view = 0;
        int left = 0, width = 0, height = 0;
        bool shown = false, enabled = false;
    };
    static constexpr std::array<const wchar_t*, 5> simButtonNames_{
        L"OverhaulRankedSim", L"OverhaulRankedSimMinus", L"OverhaulRankedSimConfirm",
        L"OverhaulRankedSimPlus", L"OverhaulRankedSimCancel"
    };
    std::array<SimButton, 5> simButtons_{};
    std::uintptr_t simRankedPage_ = 0;
    int simPressedButton_ = -1, simY_ = 0, simX_ = 0;
    float simWidth_ = 0, simHeight_ = 0;
    float simOriginX_ = 0, simOriginY_ = 0, simScaleX_ = 1, simScaleY_ = 1;
    RECT simClient_{};
    int simRankedCount_ = 1;
    int simRankedMenu_ = 0;
    ULONGLONG simRankedUntil_ = 0, simRankedPoll_ = 0;
    int simRankedMode_ = 2;
    std::string simResultText_;
    int simRenderedCount_ = 0;
    std::string simRankedStatus_;
    std::array<bool, forfeitFlags.size()> previousForfeitFlags_{};
    std::shared_ptr<int> life_;
    std::filesystem::path folder_;
    std::optional<std::filesystem::file_time_type> ratingsStamp_;
    std::array<Rating, 3> ratings_{};
    std::array<int, 3> nodeRows_{};
    std::map<std::pair<int, int>, int> localNodes_;
    std::string owner_, phase_;
    std::uintptr_t tree_ = 0;
    std::uintptr_t errorStore_ = 0;
    std::wstring previousError_;
    std::uintptr_t tiles_ = 0;
    bool layoutDirty_ = true, nodesDirty_ = true, mouseDown_ = false, acceptDown_ = false;
    int pressedTile_ = -1;
    int confirmKeys_[2]{};
    ULONGLONG nextLayout_ = 0, nextNodeCheck_ = 0;
    std::array<int, 4> people_{};
    int displayedSlot_ = -2;
    int hoveredSlot_ = -1, lastSelectedSlot_ = -1;
    std::uintptr_t countersPage_ = 0;
    std::uintptr_t populationStore_ = 0;
    int savedPopulation_ = -1;
    POINT pointer_{};
    bool hoverFocused_ = false;
    ULONGLONG nextHover_ = 0, pageOpenedAt_ = GetTickCount64();
    ULONGLONG nextPoll_ = 0, requestUntil_ = 0;
    bool cancelHeld_ = false, menuLogged_ = false;
    int cancelKeys_[2]{};
    std::uintptr_t resultServer_ = 0;
    ULONGLONG nextResultRead_ = 0, nextResultLayout_ = 0;
    float resultWidth_ = 0, resultHeight_ = 0;
    int resultLayoutAttempts_ = 0;
    std::uint64_t lastResultExpiry_ = 0;
    std::uintptr_t rankedStore_ = 0;
    std::wstring previousCardTitle_, projectedCardTitle_;
    std::array<int,2> previousCardColors_{}, projectedCardColors_{};
    std::array<int,2> equippedTitleColors_{-1,-1};
    std::array<Name,2> cardColorColumns_{Name{-1,0},Name{-1,0}};
    int titleRow_ = -1;
    ULONGLONG leaveAt_ = 0;
    int resultMode_ = 0;
    std::string resultOwner_;
    struct RematchRequest { std::string owner; int mode; ULONGLONG expires; };
    std::optional<RematchRequest> rematch_;
    struct ResultRating {
        bool local;
        int mmr, previous, tier, oldTier, division;
        std::string title, name;
    };
    std::vector<ResultRating> resultRatings_;
    struct ResultBadge {
        float x, y, rowPitch;
        int tier, mmr, delta;
    };
    std::vector<ResultBadge> resultBadges_;
    struct ResultPortrait { float x,y,w,h; std::unique_ptr<ImageWrapper> image; };
    std::vector<ResultPortrait> resultPortraits_;
    bool scoreboardVisible_ = false;
    std::uintptr_t resultRankPanel_ = 0;
    ULONGLONG resultRankAnimationAt_ = 0;
    bool readyRenamed_ = false, resultInitialized_ = false, resultDecorated_ = false;
    int previousResultDivision_ = 0;

    bool setNumber(std::uintptr_t store, const char* table, int row, const char* column, int value,
            const char* setter = "SetIntValue") {
        const auto tableId = findName(table);
        const auto columnId = titleColumn(table,column);
        if (!isKind(store, "GFxDataStore_X") || tableId.index < 0 || columnId.index < 0 || row < 0) return false;
        CountParams count{tableId, 0};
        if (!callOn(store, "GetRowCount", count, sizeof(count)) || row >= count.value) return false;
        IntParams args{tableId, row, columnId, value};
        return callOn(store, setter, args, sizeof(args));
    }

    Name titleColumn(const char* table,const char* column) {
        if (std::string_view(table) == "PlayerTitlesPlayerTitles") {
            if (std::string_view(column) == "Color" && cardColorColumns_[0].index >= 0) return cardColorColumns_[0];
            if (std::string_view(column) == "GlowColor" && cardColorColumns_[1].index >= 0) return cardColorColumns_[1];
        }
        return findName(column);
    }

    bool setFlag(std::uintptr_t store, const char* table, int row, const char* column, bool value) {
        return setNumber(store, table, row, column, value ? 1 : 0, "SetBoolValue");
    }

    ScaleformValue cell(std::uintptr_t store, const char* table, int row, const char* column) {
        struct Params { Name table; int row; Name column; int padding; ScaleformValue value; };
        Params args{findName(table), row, titleColumn(table,column), 0, {}};
        if (row >= 0 && args.table.index >= 0 && args.column.index >= 0)
            callOn(store, "GetValue", args, sizeof(args));
        return args.value;
    }

    struct RankedArm { std::string owner; std::uint64_t fixture; };

    std::optional<RankedArm> matchArm(ServerWrapper& server, const char* fileName) {
        if (!server || server.GetbMatchEnded() || server.GetbNoContest() || gameWrapper->IsInOnlineGame() ||
            gameWrapper->IsInFreeplay() || gameWrapper->IsInReplay()) return {};
        std::ifstream input(folder_ / fileName);
        std::string owner;
        DWORD pid = 0;
        std::uint64_t fixture = 0, expires = 0;
        const auto now = std::chrono::duration_cast<std::chrono::milliseconds>(
            std::chrono::system_clock::now().time_since_epoch()).count();
        if (!(input >> owner >> pid >> fixture >> expires) || pid != GetCurrentProcessId() ||
            !fixture || now < 0 || expires <= static_cast<std::uint64_t>(now) ||
            !session().starts_with(owner + '\t')) return {};
        return RankedArm{std::move(owner), fixture};
    }

    std::optional<RankedArm> rankedArm(ServerWrapper& server) {
        return matchArm(server, "overhaul-ranked-arm.tsv");
    }

    bool restPaused_=false;
    std::uintptr_t restMenu_=0, restScreen_=0, restView_=0;
    void closeRest() {
        pausedSeries_=0;
        restPaused_=false;
        if (restView_) {
            parkSimulationButton(restView_);
            if(restScreen_ && isKind(restScreen_,"GFxObject")){
                const auto attached=gfxObject(restScreen_,L"OverhaulSimRest");
                if(attached && attached!=restView_)parkSimulationButton(attached);
            }
        }
        restMenu_=restScreen_=restView_=0;
    }

    void simulateRest(ServerWrapper& server) {
        if (!matchArm(server, "overhaul-series-arm.tsv") || rankedArm(server)) return;
        auto teams = server.GetTeams();
        if (teams.Count() != 2) return;
        auto blue = teams.Get(0);
        auto orange = teams.Get(1);
        if (!blue || !orange || blue.GetTeamNum() == orange.GetTeamNum()) return;
        if (blue.GetTeamNum() != 0) std::swap(blue, orange);
        const int left=server.GetSecondsRemaining();
        if (left<0 || left>7200) return;
        int shots[2]{};
        seriesSim::Teams additions;
        std::array<std::vector<int>,2> roster;
        auto players=server.GetPRIs();
        for (int i=0;i<players.Count();++i) {
            auto player=players.Get(i);
            if (player && !player.IsSpectator() && player.GetTeamNum()<2) {
                const auto team=player.GetTeamNum();
                roster[team].push_back(i);
                additions[team].emplace_back();
                shots[team]+=std::clamp(player.GetMatchShots(),0,200);
            }
        }
        std::mt19937 random(static_cast<unsigned>(GetTickCount64()));
        const int duration=server.GetGameTime();
        const auto result=seriesSim::finish(left,duration>0 && duration<=7200 ? duration : 300,blue.GetScore(),orange.GetScore(),
            shots[0],shots[1],server.GetbOverTime(),random);
        const int blueScore=result.blue, orangeScore=result.orange;
        cvarManager->log("Overhaul: remaining seconds "+std::to_string(left)+" from "+
            std::to_string(blue.GetScore())+"-"+std::to_string(orange.GetScore()));
        closeRest();
        seriesSim::distribute(additions,blueScore-blue.GetScore(),orangeScore-orange.GetScore(),
            server.GetbOverTime()?0:left,random);
        for(int t=0;t<2;++t)for(std::size_t i=0;i<roster[t].size();++i){
            auto player=players.Get(roster[t][i]);
            const auto& d=additions[t][i];
            player.SetMatchGoals(player.GetMatchGoals()+d.goals);
            player.SetMatchAssists(player.GetMatchAssists()+d.assists);
            player.SetMatchShots(player.GetMatchShots()+d.shots);
            player.SetMatchSaves(player.GetMatchSaves()+d.saves);
            player.SetMatchDemolishes(player.GetMatchDemolishes()+d.demos);
            player.SetMatchScore(player.GetMatchScore()+d.score);
        }
        blue.SetScore(blueScore);
        orange.SetScore(orangeScore);
        if (result.overtime) server.SetbOverTime(true);
        server.SetSecondsRemaining(0);
        server.SetGameTimeRemaining(0.f);
        server.EndGame();
        cvarManager->log("Overhaul: simulated the rest of the career game (" +
            std::to_string(blueScore) + "-" + std::to_string(orangeScore) + ")");
    }

    void drawSimRest(CanvasWrapper&) {
        if (!pausedSeries_) return;
        auto server = gameWrapper->GetGameEventAsServer();
        if (!server || server.memory_address != pausedSeries_ || server.GetbMatchEnded() ||
            gameWrapper->IsInOnlineGame()) {
            closeRest();
            return;
        }
        const bool paused=gameWrapper->IsPaused() || !!server.GetPauser();
        if(restPaused_ && !paused){closeRest();return;}
        restPaused_=paused;
        if (!restView_ && restMenu_) {
            if (const auto current=topScaleformScreen(restMenu_)) restScreen_=current;
        }
        const auto screen = restScreen_;
        const auto stage = gfxObject(screen,L"stage");
        const float width=gfxFloat(stage,L"stageWidth",0), height=gfxFloat(stage,L"stageHeight",0);
        const auto [ox,sx]=toStageAxis(screen,0,true);
        const auto [oy,sy]=toStageAxis(screen,0,false);
        const float x=width*.5f-164.f*sx, y=height*.86f;
        if (!restView_ && screen && width>0 && height>0 && sx>0 && sy>0) {
            restView_=attachRankClip(screen,L"OverhaulSimRest",L"NewBasicMenuButtonWithIcon");
            if (restView_) {
                gfxSetString(restView_,L"label",L"SIM THE REST    [M / Y]");
                gfxInvoke(restView_,L"validateNow",nullptr,0);
                gfxSetInt(restView_,L"width",328);
                gfxSetInt(restView_,L"x",int((x-ox)/sx));
                gfxSetInt(restView_,L"y",int((y-oy)/sy));
                gfxSetFloat(restView_,L"alpha",1.f);
                for (auto key : {L"visible",L"enabled",L"mouseEnabled",L"focusable",L"tabEnabled"})
                    gfxSetBool(restView_,key,true);
            }
        }
        const int buttonHeight=restView_ ? gfxInt(restView_,L"height").value_or(42) : 0;
        const HWND window = GetForegroundWindow();
        DWORD process = 0;
        GetWindowThreadProcessId(window, &process);
        const bool focused = process == GetCurrentProcessId();
        RECT client{};
        POINT pointer{};
        bool hover = false;
        if (focused && GetCursorPos(&pointer) && ScreenToClient(window, &pointer) &&
            GetClientRect(window, &client) && client.right > 0 && client.bottom > 0) {
            const float px = float(pointer.x) * width / client.right;
            const float py = float(pointer.y) * height / client.bottom;
            hover = restView_ && px >= x && px < x + 328.f*sx && py >= y && py < y + buttonHeight*sy;
        }
        const bool mouse = focused && (GetAsyncKeyState(VK_LBUTTON) & 0x8000);
        const bool key = focused && ((GetAsyncKeyState('M') & 0x8000) ||
            (simControllerKey_ > 0 && gameWrapper->IsKeyPressed(simControllerKey_)));
        if (restView_ && (key || (hover && mouse)) && !simPressed_) simulateRest(server);
        simPressed_ = mouse || key;
    }

    void restoreForfeitMenu() {
        const auto store = std::exchange(forfeitStore_, 0);
        for (std::size_t i = 0; store && i < forfeitFlags.size(); ++i)
            setFlag(store, "GameEvent", 0, forfeitFlags[i], previousForfeitFlags_[i]);
    }

    void enableForfeitMenu(std::uintptr_t data) {
        auto server = gameWrapper->GetGameEventAsServer();
        if (forfeitStore_ || !rankedArm(server)) return;
        const auto store = objectProperty(objectProperty(data, "Shell"), "DataStore");
        if (!isKind(store, "GFxDataStore_X")) return;
        for (std::size_t i = 0; i < forfeitFlags.size(); ++i)
            previousForfeitFlags_[i] = cell(store, "GameEvent", 0, forfeitFlags[i]).boolean != 0;
        forfeitStore_ = store;
        for (const auto* flag : forfeitFlags) setFlag(store, "GameEvent", 0, flag, true);
    }

    std::uint64_t opponentDecisionFixture_=0;
    int lastDeficit_=0;
    void opponentForfeit(ServerWrapper& server) {
        if(!server || server.GetbMatchEnded() || gameWrapper->IsInOnlineGame() ||
           gameWrapper->IsInFreeplay() || gameWrapper->IsInReplay())return;
        const int left=server.GetSecondsRemaining();
        if(left<=0 || left>210)return;
        auto teams=server.GetTeams();
        auto pc=gameWrapper->GetPlayerController();
        if(!pc || teams.Count()!=2)return;
        auto pri=pc.GetPRI();
        if(!pri || pri.IsSpectator() || pri.GetTeamNum()>1)return;
        auto home=teams.Get(0), away=teams.Get(1);
        if(!home||!away)return;
        if(home.GetTeamNum()!=pri.GetTeamNum())std::swap(home,away);
        if(home.GetTeamNum()!=pri.GetTeamNum()||away.GetTeamNum()==pri.GetTeamNum())return;
        const int gap=home.GetScore()-away.GetScore();
        if(gap<3 || (gap<5 && left>90))return;
        auto arm=rankedArm(server);
        if(!arm)return;
        if(arm->fixture!=opponentDecisionFixture_){opponentDecisionFixture_=arm->fixture;lastDeficit_=0;}
        if(gap<=lastDeficit_)return;
        lastDeficit_=gap;
        const auto roll=(arm->fixture*37+gap*71+left*17)%100;
        if(roll<static_cast<unsigned>(std::min(95,25+(gap-3)*14+(left<45?20:0))))forfeitRanked(true);
    }

    void forfeitRanked(bool opponent=false) {
        auto server = gameWrapper->GetGameEventAsServer();
        const auto arm = rankedArm(server);
        if (!arm) return;
        auto controller = gameWrapper->GetPlayerController();
        if (!controller) return;
        auto pri = controller.GetPRI();
        if (!pri || pri.IsSpectator() || pri.GetTeamNum() > 1) return;
        auto teams = server.GetTeams();
        if (teams.Count() != 2) return;
        auto team = teams.Get(0);
        if (!team || team.GetTeamNum() != pri.GetTeamNum()) team = teams.Get(1);
        if (!team || team.GetTeamNum() != pri.GetTeamNum() || team.GetbForfeit()) return;

        auto rival=teams.Get(team.GetTeamNum()==teams.Get(0).GetTeamNum()?1:0);
        if(!rival || rival.GetbForfeit())return;
        const int localScore=team.GetScore(), awayScore=rival.GetScore();
        if(opponent){
            if(localScore<=awayScore)return;
            std::swap(team,rival);
        }
        const auto target = folder_ / "overhaul-ranked-forfeit.tsv";
        const auto temp = folder_ / "overhaul-ranked-forfeit.tmp";
        {
            std::ofstream output(temp, std::ios::trunc);
            output << arm->owner << '\t' << GetCurrentProcessId() << '\t' << arm->fixture;
            if(opponent)output << '\t' << rival.GetScore() << '\t' << team.GetScore() << "\taway";
            output << '\n';
            output.close();
            if (!output) return;
        }
        if (!MoveFileExW(temp.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING)) return;
        restoreForfeitMenu();
        int unused = 0;
        if (!callOn(team.memory_address, "Forfeit", unused, 0) || !team.GetbForfeit()) {
            std::error_code error;
            std::filesystem::remove(target, error);
            return;
        }
        // The native replay state can defer ending the game after Team.Forfeit.
        if (!server.GetbMatchEnded()) server.EndGame();
        auto winner = server.GetMatchWinner();
        // The winning PRI can be unavailable until after the replay. A confirmed team forfeit
        // is sufficient to preserve the two live scores for the Hub's result watcher.
        if (!winner || winner.GetTeamNum() != team.GetTeamNum()) {
            std::ofstream output(temp, std::ios::trunc);
            output << arm->owner << '\t' << GetCurrentProcessId() << '\t' << arm->fixture << '\t'
                << localScore << '\t' << awayScore << (opponent?"\taway":"") << '\n';
            output.close();
            if (output && MoveFileExW(temp.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING))
                cvarManager->log("Overhaul ranked: confirmed forfeit result for fixture " + std::to_string(arm->fixture));
        }
        cvarManager->log(std::string(opponent?"Overhaul ranked: opponent forfeit for fixture ":"Overhaul ranked: local forfeit for fixture ") + std::to_string(arm->fixture));
    }

    int numberCell(std::uintptr_t store, const char* table, int row, const char* column) {
        const auto value = cell(store, table, row, column);
        if (value.type == 2 && value.number >= -10000000 && value.number <= 10000000)
            return static_cast<int>(value.number);
        return value.type == 3 || value.type == 7 ? value.integer : -1;
    }

    int titleColorCell(std::uintptr_t store,const char* table,int row,const char* column) {
        const auto value = cell(store,table,row,column);
        if (value.type == 2 && value.number >= 0 && value.number <= 16777215.f)
            return static_cast<int>(value.number);
        return value.type == 3 || value.type == 7 ? value.integer : -1;
    }

    std::wstring stringCell(std::uintptr_t store, const char* table, int row, const char* column) {
        const auto value = cell(store, table, row, column);
        return value.type == 4 ? copyString(value.stringValue) : std::wstring{};
    }

    std::wstring copyString(const Array& str,int maxLength = 240) {
        if (str.count < 2 || str.count > maxLength || str.capacity < str.count) return {};
        std::wstring text(str.count, L'\0');
        if (!ReadProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(str.data),
            text.data(), text.size() * sizeof(wchar_t), nullptr) || text.back() != L'\0') return {};
        text.pop_back();
        return text;
    }

    std::wstring gfxText(std::uintptr_t object, const wchar_t* member) {
        const auto length = static_cast<int>(std::wcslen(member) + 1);
        struct Params { Array path, result; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), length, length}, {}};
        return callOn(object, "GetString", args, sizeof(args)) ? copyString(args.result) : std::wstring{};
    }

    bool setString(std::uintptr_t store, const char* table, const char* column, const std::wstring& value,
            int row = 0) {
        const auto binding = findName(table);
        const auto fieldName = findName(column);
        if (!isKind(store, "GFxDataStore_X") || binding.index < 0 || fieldName.index < 0) return false;
        const int length = static_cast<int>(value.size() + 1);
        StringParams args{binding, row, fieldName, 0, {reinterpret_cast<std::uintptr_t>(value.c_str()), length, length}};
        return callOn(store, "SetStringValue", args, sizeof(args));
    }

    bool loadResult() {
        const auto snapshot = session();
        if (snapshot.empty()) return false;
        const auto owner = snapshot.substr(0, snapshot.find('\t'));
        std::ifstream input(folder_ / "overhaul-ranked-result.tsv");
        std::string line, token, pid;
        if (!std::getline(input, line)) return false;
        std::istringstream header(line);
        std::uint64_t expires = 0;
        int mode = 0;
        if (!(header >> token >> pid >> mode >> expires) || token != owner ||
            pid != std::to_string(GetCurrentProcessId()) || mode < 1 || mode > 3) return false;
        const auto now = std::chrono::duration_cast<std::chrono::milliseconds>(
            std::chrono::system_clock::now().time_since_epoch()).count();
        if (now < 0 || expires < static_cast<std::uint64_t>(now) || expires == lastResultExpiry_) return false;
        std::vector<ResultRating> ratings;
        while (ratings.size() < static_cast<std::size_t>(mode * 2) && std::getline(input, line)) {
            std::istringstream row(line);
            ResultRating rating{};
            std::string title, name;
            if (!(row >> rating.local >> rating.mmr >> rating.previous >> rating.tier >> rating.oldTier >> rating.division) ||
                row.get() != '\t' || !std::getline(row, title, '\t') || !std::getline(row, name) ||
                rating.tier < 1 || rating.tier > 22 || rating.oldTier < 1 || rating.oldTier > 22 ||
                rating.mmr < 0 || rating.mmr > 4000 || rating.previous < 0 || rating.previous > 4000 ||
                rating.division < 0 || rating.division > 4 || name.empty() || name.size() > 240) return false;
            rating.title = std::move(title);
            rating.name = std::move(name);
            ratings.push_back(std::move(rating));
        }
        if (ratings.size() != static_cast<std::size_t>(mode * 2) || !ratings.front().local) return false;
        resultRatings_ = std::move(ratings);
        equippedTitleColors_ = {-1,-1};
        for (auto& color : equippedTitleColors_) {
            int value{};
            if (header >> value && value >= 0 && value <= 0xFFFFFF) color = value;
        }
        int previousDivision{};
        previousResultDivision_ = header >> previousDivision && previousDivision >= 1 && previousDivision <= 4 ?
            previousDivision : 0;
        lastResultExpiry_ = expires;
        resultOwner_ = owner;
        resultMode_ = mode;
        return true;
    }

    void clearRankedPresentation() {
        if (rankedStore_ && isKind(rankedStore_, "GFxDataStore_X")) {
            if (titleRow_ >= 0 && stringCell(rankedStore_, "PlayerTitlesPlayerTitles", titleRow_, "Text") == projectedCardTitle_) {
                for (std::size_t i = 0; i < previousCardColors_.size(); ++i) {
                    const char* field = i == 0 ? "Color" : "GlowColor";
                    if (previousCardColors_[i] != -1 && projectedCardColors_[i] != -1 &&
                        titleColorCell(rankedStore_,"PlayerTitlesPlayerTitles",titleRow_,field) == projectedCardColors_[i])
                        setNumber(rankedStore_,"PlayerTitlesPlayerTitles",titleRow_,field,previousCardColors_[i]);
                }
                setString(rankedStore_, "PlayerTitlesPlayerTitles", "Text", previousCardTitle_, titleRow_);
            }
        }
        rankedStore_ = 0;
        cardColorColumns_ = {Name{-1,0},Name{-1,0}};
        titleRow_ = -1;
    }

    void addResultPortrait(const ResultRating& rating,std::uintptr_t renderer,float x,float y,float width,float height) {
        if (rating.local || width <= 0 || height <= 0) return;
        auto key = canonicalId(rating.name);
        std::erase_if(key,[](const char ch) {
            return !((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9'));
        });
        if (key.empty() || key.size() > 64) return;
        const auto photo = folder_ / "photos" / (key + ".png");
        std::error_code error;
        if (!std::filesystem::is_regular_file(photo,error)) return;
        const auto unit = height / 1080.0f;
        float side = 42.0f * unit;
        float left = x * width + 5.0f * unit;
        float top = y * height - side / 2 + 8.0f * unit;
        if (renderer) {
            const auto avatar = gfxObject(renderer,L"playerAvatar");
            const auto frame = gfxObject(avatar,L"avatarFrame");
            const auto bounds = gfxObject(gfxObject(frame ? frame : avatar,L"transform"),L"pixelBounds");
            const auto bx = gfxFloat(bounds,L"x",-1), by = gfxFloat(bounds,L"y",-1);
            const auto bw = gfxFloat(bounds,L"width",0), bh = gfxFloat(bounds,L"height",0);
            const auto size = std::min(bw,bh) - 9.0f * unit;
            if (size > height * .018f && size < height * .065f &&
                std::abs(bx + bw / 2 - (left + side / 2)) < 14 * unit &&
                std::abs(by + bh / 2 - (top + side / 2)) < 14 * unit) {
                side = size;
                left = bx + (bw - size) / 2;
                top = by + (bh - size) / 2;
            }
        }
        resultPortraits_.push_back({left/width,top/height,side/width,side/height,
            std::make_unique<ImageWrapper>(photo,true,false)});
    }

    void layoutResult(ServerWrapper& server,std::uintptr_t scoreboard,std::uintptr_t store,float width,float height) {
        resultBadges_.clear();
        resultPortraits_.clear();
        if (width <= 0 || height <= 0) return;

        std::vector<std::wstring> ratingNames;
        for (const auto& rating : resultRatings_) {
            const auto length = MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,rating.name.data(),
                static_cast<int>(rating.name.size()),nullptr,0);
            auto& name = ratingNames.emplace_back(length,L'\0');
            if (length > 0) MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,rating.name.data(),
                static_cast<int>(rating.name.size()),name.data(),length);
        }
        const auto matchName = [&](const std::wstring& name) -> const ResultRating* {
            if (name.empty()) return nullptr;
            const auto match = std::find(ratingNames.begin(),ratingNames.end(),name);
            if (match == ratingNames.end() || std::find(std::next(match),ratingNames.end(),name) != ratingNames.end())
                return nullptr;
            return &resultRatings_[match - ratingNames.begin()];
        };
        const auto displayedRating = [&](std::uintptr_t renderer) -> const ResultRating* {
            auto name = gfxText(gfxObject(renderer,L"playerNameTextField"),L"text");
            auto* rating = matchName(name);
            if (!rating && name.starts_with(L"[")) {
                const auto end = name.find(L']');
                const auto first = end == std::wstring::npos ? end : name.find_first_not_of(L" \x00a0",end + 1);
                if (first != std::wstring::npos) rating = matchName(name.substr(first));
            }
            return rating;
        };
        const auto order = store ? cell(store,"Scoreboard",0,"SortedPlayerIDs") : ScaleformValue{};
        std::wistringstream ids(order.type == 4 ? copyString(order.stringValue,4096) : std::wstring{});
        std::map<std::wstring,int> infoRows;
        CountParams count{findName("PlayerInfo"),0};
        if (order.type == 4 && callOn(store,"GetRowCount",count,sizeof(count))) {
            for (int row = 0; row < std::min(count.value,32); ++row) {
                auto id = stringCell(store,"PlayerInfo",row,"PlayerIDString");
                if (id.empty()) continue;
                const auto [entry,inserted] = infoRows.emplace(std::move(id),row);
                if (!inserted) entry->second = -1;
            }
        }

        // Match the native ScoreboardView's team split of SortedPlayerIDs.
        // Unmatched displayed players still take up a row.
        std::array<std::vector<const ResultRating*>,2> teams;
        std::wstring id;
        while (std::getline(ids,id,L',')) {
            const auto info = infoRows.find(id);
            if (info == infoRows.end() || info->second < 0) continue;
            const auto row = info->second;
            const int team = numberCell(store,"PlayerInfo",row,"Team");
            if (team < 0 || team > 1) continue;
            const auto name = stringCell(store,"PlayerInfo",row,"PlayerName");
            const bool local = cell(store,"PlayerInfo",row,"bLocalPlayer").boolean != 0;
            const auto* match = local ? &resultRatings_.front() : matchName(name);
            teams[team].push_back(match && match->local == local ? match : nullptr);
        }

        // A post-game shell can lose its PlayerInfo bindings before the movie
        // opens. Recover the game's score order from its still-live PRI roster.
        using Scored=std::pair<int,const ResultRating*>;
        std::array<std::vector<Scored>,2> roster;
        auto players=server.GetPRIs();
        auto pc=gameWrapper->GetPlayerController();
        const auto local=pc?pc.GetPRI().memory_address:0;
        for(int i=0;i<players.Count();++i){
            auto p=players.Get(i);
            if(!p||p.IsSpectator()||p.GetTeamNum()>1)continue;
            const auto name=p.GetPlayerName().ToString();
            const auto it=std::find_if(resultRatings_.begin(),resultRatings_.end(),[&](const ResultRating& r){
                return r.name==name;
            });
            const auto* match=p.memory_address==local ? &resultRatings_.front() :
                it!=resultRatings_.end()?&*it:nullptr;
            roster[p.GetTeamNum()].emplace_back(p.GetMatchScore(),match);
        }
        for(auto& side:roster)std::stable_sort(side.begin(),side.end(),[](auto a,auto b){return a.first>b.first;});
        std::array<int,2> scores{};
        auto nativeTeams = server.GetTeams();
        for (int i = 0; i < nativeTeams.Count(); ++i) {
            auto team = nativeTeams.Get(i);
            if (team && team.GetTeamNum() < scores.size()) scores[team.GetTeamNum()] = team.GetScore();
        }
        auto nativeWinner = server.GetMatchWinner();
        const int winner = nativeWinner ? nativeWinner.GetTeamNum() : scores[1] > scores[0] ? 1 : 0;
        constexpr float centerToAvatar = 305.0f / 1080.0f;
        const auto rowEdge = 0.5f - height * centerToAvatar / width;
        for (int team = 0; team < 2; ++team) {
            const auto nativeTeam = gfxObject(scoreboard,team == 0 ? L"team0View" : L"team1View");
            const auto index = gfxInt(nativeTeam,L"teamIndex").value_or(team);
            if (index < 0 || index > 1) continue;
            auto& ratings = teams[index];
            const auto renderers = gfxObject(nativeTeam,L"m_playerRenderers");
            if (ratings.size() != static_cast<std::size_t>(resultMode_) ||
                std::find(ratings.begin(),ratings.end(),nullptr) != ratings.end() ||
                std::set(ratings.begin(),ratings.end()).size() != ratings.size()) {
                // Read the displayed rows when the datastore order is absent or ambiguous.
                ratings.assign(resultMode_,nullptr);
                for (int row = 0; row < resultMode_; ++row) {
                    const auto renderer = gfxElementObject(renderers,row);
                    const auto* rating = displayedRating(renderer);
                    if (rating && std::find(ratings.begin(),ratings.end(),rating) == ratings.end()) ratings[row] = rating;
                }
            }
            if(roster[index].size()==ratings.size()){
                for(std::size_t n=0;n<ratings.size();++n){
                    const auto* candidate=roster[index][n].second;
                    if(!ratings[n]&&candidate&&std::find(ratings.begin(),ratings.end(),candidate)==ratings.end())
                        ratings[n]=candidate;
                }
            }
            constexpr float nativeRowPitch = 38.0f;
            const auto [firstRowY,teamScaleY] = toStageAxis(nativeTeam,51.0f,false);
            for (std::size_t row = 0; row < teams[index].size(); ++row) {
                const auto* rating = teams[index][row];
                if (!rating) continue;
                const auto y = nativeTeam ? (firstRowY + nativeRowPitch * teamScaleY * static_cast<float>(row)) / height : 0.f;
                const auto fallback = (309 + (index == winner ? 0 : 88 + 57 * resultMode_) + 57 * row) / 1080.f;
                const bool hasTeamGeometry = y > 0.18f && y < 0.8f;
                const float center = hasTeamGeometry ? y : fallback;
                resultBadges_.push_back({rowEdge,center,
                    hasTeamGeometry ? nativeRowPitch * teamScaleY / height : 57.0f / 1080.f,
                    rating->tier,rating->mmr,rating->mmr - rating->previous});
                if (rating->local) continue;
                const auto renderer = gfxElementObject(renderers,static_cast<int>(row));
                const auto* displayed = displayedRating(renderer);
                if (!displayed || displayed == rating)
                    addResultPortrait(*rating,displayed ? renderer : 0,rowEdge,center,width,height);
            }
        }
    }
    bool renameReady(std::uintptr_t view) {
        const auto stage = gfxObject(view, L"stage");
        for (const auto button : {gfxObject(view, L"currentFocus"), gfxObject(stage, L"focus"),
                 gfxObject(view, L"m_readyButton")}) {
            const auto field = gfxObject(button, L"textField");
            if (!button) continue;
            const auto caption=gfxText(button,L"label"), drawn=gfxText(field,L"text");
            if (caption==L"PLAY AGAIN" && drawn==L"PLAY AGAIN")return true;
            if (caption!=L"READY" && drawn!=L"READY")continue;
            if (!gfxSetString(button, L"label", L"PLAY AGAIN")) continue;
            gfxSetString(field, L"text", L"PLAY AGAIN");
            gfxSetString(button, L"desc", L"Search again in the same playlist");
            cvarManager->log("Overhaul ranked: relabelled the native Ready control");
            return true;
        }
        return false;
    }

    static constexpr auto rankChangeName = L"OverhaulPostRankChange";

    void setResultVisibility(std::uintptr_t view, bool visible) {
        for (std::size_t row = 0; row < resultBadges_.size(); ++row) {
            const auto suffix = std::to_wstring(row);
            gfxSetBool(gfxObject(view, (L"OverhaulPostRank" + suffix).c_str()), L"visible", visible);
            gfxSetBool(gfxObject(view, (L"OverhaulPostMmr" + suffix).c_str()), L"visible", visible);
        }
    }

    bool showNativeResult(std::uintptr_t view, float width, float height) {
        const auto [originX, scaleX] = toStageX(view, 0);
        const auto [originY, scaleY] = toStageAxis(view, 0, false);
        if (width <= 0 || height <= 0 || scaleX <= 0 || scaleY <= 0) return false;
        const auto position = [&](auto clip, float x, float y) {
            gfxSetFloat(clip, L"x", (x * width - originX) / scaleX);
            gfxSetFloat(clip, L"y", (y * height - originY) / scaleY);
            gfxSetBool(clip, L"mouseEnabled", false);
            gfxSetBool(clip, L"mouseChildren", false);
        };
        const auto setRank = [&](auto clip, int tier) {
            // Only the score-row clones are static. Keep the promotion panel animated.
            const auto first = ScaleformValue::whole(1);
            gfxInvoke(clip,L"gotoAndStop",&first,1);
            const auto icon = gfxObject(clip, L"oldRankIcon");
            if (!icon) return std::uintptr_t{0};
            const auto frame = L"SkillRank_" + std::to_wstring(tier);
            const auto arg = ScaleformValue::text(frame.c_str());
            gfxInvoke(icon, L"gotoAndStop", &arg, 1);
            gfxSetBool(icon, L"visible", true);
            for (const auto* field : {L"labelTextfield", L"oldRankNameLabel", L"newRankNameLabel", L"divisionAnim",
                     L"newRankIcon", L"rankIconGlow", L"divisionLabel", L"rankUpArrow", L"rankDownArrow", L"oldTournamentRankIcon", L"newTournamentRankIcon"})
                gfxSetBool(gfxObject(clip, field), L"visible", false);
            return icon;
        };
        std::size_t shown = 0;
        for (std::size_t row = 0; row < resultBadges_.size(); ++row) {
            const auto suffix = std::to_wstring(row);
            const auto iconName = L"OverhaulPostRank" + suffix;
            const auto mmrName = L"OverhaulPostMmr" + suffix;
            const auto& badge = resultBadges_[row];
            const auto clip = attachRankClip(view, iconName.c_str(), L"RankStatusViewMovie");
            const auto mmr = attachRankClip(view, mmrName.c_str(), L"RankNameLabel");
            const auto icon = setRank(clip, badge.tier);
            if (!icon || !mmr) continue;
            // Scale the outer clip so the rank frame's timeline cannot overwrite the size.
            const auto iconWidth = gfxFloat(icon, L"width", 0);
            const auto badgeScale = iconWidth > 0
                ? std::clamp(width * 0.052f / (scaleX * iconWidth), 0.17f, 0.68f) : 0.48f;
            gfxSetFloat(clip, L"scaleX", badgeScale);
            gfxSetFloat(clip, L"scaleY", badgeScale);
            const auto iconCenter = badge.x - 0.027f - height * 8.0f / (1080.0f * width);
            const auto iconAnchorY = badge.y - gfxFloat(icon, L"y", 0) * badgeScale * scaleY / height;
            position(clip, iconCenter - gfxFloat(icon, L"x", 0) * badgeScale * scaleX / width, iconAnchorY);
            gfxSetBool(clip, L"visible", true);
            // pixelBounds includes the registration offset and glow in the native rank art.
            const auto bounds = gfxObject(gfxObject(icon, L"transform"), L"pixelBounds");
            const auto boundsWidth = gfxFloat(bounds, L"width", 0);
            const auto boundsHeight = gfxFloat(bounds, L"height", 0);
            constexpr float avatarGap = 0.006f;
            constexpr float numberGap = 0.005f;
            constexpr float defaultEmblemWidth = 0.028f;
            const auto emblemRight = badge.x - avatarGap - height * 8.0f / (1080.0f * width);
            auto textEdge = emblemRight - defaultEmblemWidth - numberGap;
            float iconY = (iconAnchorY * height - originY) / scaleY;
            if (boundsWidth > 0 && boundsWidth < width * 0.12f && boundsHeight > 0 && boundsHeight < height * 0.12f) {
                const auto right = (gfxFloat(bounds, L"x", 0) + boundsWidth) / width;
                const auto centerY = (gfxFloat(bounds, L"y", 0) + boundsHeight * 0.5f) / height;
                if (std::abs(right - badge.x) < 0.12f && std::abs(centerY - badge.y) < 0.08f) {
                    gfxSetFloat(clip, L"x", gfxFloat(clip, L"x", 0) + (emblemRight - right) * width / scaleX);
                    textEdge = emblemRight - std::max(defaultEmblemWidth, boundsWidth / width) - numberGap;
                    iconY += (badge.y - centerY) * height / scaleY;
                }
            }
            // Scaleform's reported rectangle includes transparent art. At the native
            // 38-unit pitch the visible emblem center is 9.75 units below its anchor.
            constexpr float emblemCenterOffset = 9.75f / 38.0f;
            gfxSetFloat(clip, L"y", iconY - badge.rowPitch * emblemCenterOffset * height / scaleY);
            const auto delta = (badge.delta >= 0 ? L"+" : L"") + std::to_wstring(badge.delta);
            const auto color = badge.delta < 0 ? L"#FE4A4A" : badge.delta > 0 ? L"#FFED83" : L"#FFFFFF";
            const std::wstring font = L"$HeaderFont";
            const auto text = L"<font face='" + font + L"' size='15' color='" + color +
                L"'>" + delta + L"&nbsp;&nbsp;&nbsp;</font><font face='" + font +
                L"' size='17' color='#FFFFFF'>" + std::to_wstring(badge.mmr) + L"</font>";
            gfxSetString(mmr, L"htmlText", text.c_str());
            const auto field = gfxObject(mmr, L"textField");
            // The edit field's bounds cancel its timeline offset inside RankNameLabel.
            const auto textRight = gfxFloat(field, L"textWidth", 63.0f) + 2.0f;
            const auto textCenter = gfxFloat(field, L"textHeight", 16.0f) * 0.5f + 2.0f;
            // Align visible ink with the rank art rather than the label's line box.
            constexpr float glyphCenterOffset = 7.0f / 38.0f;
            constexpr float emblemBaselineAdjustment = 5.0f / 1080.0f;
            const auto textX = textEdge - textRight * scaleX / width;
            const auto textY = badge.y + badge.rowPitch * glyphCenterOffset - textCenter * scaleY / height +
                emblemBaselineAdjustment;
            position(mmr,textX,textY);
            gfxSetBool(mmr, L"visible", true);
            ++shown;
        }
        return shown == resultRatings_.size();
    }

    void syncResultRankChange(std::uintptr_t view, bool visible, ULONGLONG now, float width, float height) {
        const auto& player = resultRatings_.front();
        const int tier = player.tier - player.oldTier;
        const int division = player.division - previousResultDivision_;
        if (!tier && (!player.division || !previousResultDivision_ || !division)) return;
        const auto nativePanel = gfxObject(view,L"rankStatusView");
        const auto fallbackPanel = gfxObject(view,rankChangeName);
        if(nativePanel && fallbackPanel && nativePanel!=fallbackPanel)gfxSetBool(fallbackPanel,L"visible",false);
        auto panel = nativePanel ? nativePanel : fallbackPanel;
        if (!visible) {
            if (panel && panel == resultRankPanel_ && scoreboardVisible_) gfxSetBool(panel,L"visible",false);
            return;
        }
        if (!panel) panel = attachRankClip(view,rankChangeName,L"RankStatusViewMovie");
        if (!panel) return;
        const bool improved = tier ? tier > 0 : division > 0;
        const auto animation = ScaleformValue::text(improved ? L"rankUp" : L"rankDown");
        const auto label = gfxObject(panel,L"labelTextfield");
        const auto liftText = [&](std::uintptr_t field) {
            const auto parent = gfxObject(field,L"parent");
            const auto scale = toStageAxis(parent,0,false).second;
            if (field && height > 0 && scale > 0)
                gfxSetFloat(field,L"y",gfxFloat(field,L"y",0) - height * .022f / scale);
        };
        const auto setIcon = [&](const wchar_t* name,int rank) {
            const auto icon = gfxObject(panel,name);
            const auto frame = L"SkillRank_" + std::to_wstring(rank);
            const auto arg = ScaleformValue::text(frame.c_str());
            gfxInvoke(icon,L"gotoAndStop",&arg,1);
            // Shrink the rank art inside its clip to keep the panel's text and keyframes.
            constexpr float badgeScale = .72f;
            gfxSetFloat(icon,L"scaleX",gfxFloat(icon,L"scaleX",1) * badgeScale);
            gfxSetFloat(icon,L"scaleY",gfxFloat(icon,L"scaleY",1) * badgeScale);
            gfxSetBool(icon,L"visible",true);
        };
        const auto divisionText = [](int rank) {
            constexpr const wchar_t* roman[]{L"",L"I",L"II",L"III",L"IV"};
            return rank ? std::wstring(L"DIVISION ") + roman[rank] : std::wstring{};
        };
        if (resultRankPanel_ != panel) {
            resultRankPanel_ = panel;
            resultRankAnimationAt_ = now + 1200;
            const auto first = ScaleformValue::whole(1);
            gfxInvoke(panel,L"gotoAndStop",&first,1);
            constexpr float scale = .72f;
            gfxSetFloat(panel,L"scaleX",scale);
            gfxSetFloat(panel,L"scaleY",scale);
            if (!label || width <= 0 || height <= 0) {
                gfxSetFloat(panel,L"x",gfxFloat(view,L"width",1280) * .55f);
                gfxSetFloat(panel,L"y",gfxFloat(view,L"height",720) * .82f);
            }
            constexpr const wchar_t* names[]{L"",L"Bronze I",L"Bronze II",L"Bronze III",L"Silver I",L"Silver II",
                L"Silver III",L"Gold I",L"Gold II",L"Gold III",L"Platinum I",L"Platinum II",L"Platinum III",
                L"Diamond I",L"Diamond II",L"Diamond III",L"Champion I",L"Champion II",L"Champion III",
                L"Grand Champion I",L"Grand Champion II",L"Grand Champion III",L"Supersonic Legend"};
            const auto status = gfxObject(panel,L"labelTextfield");
            liftText(status);
            const auto* change = tier > 0 ? L"PROMOTION" : tier < 0 ? L"DEMOTION" :
                division > 0 ? L"DIVISION UP" : L"DIVISION DOWN";
            gfxSetString(status,L"text",change);
            gfxSetFloat(status,L"textColor",static_cast<float>(improved ? 0x9EFBAB : 0xFF7979));
            const auto oldName = gfxObject(panel,L"oldRankNameLabel");
            liftText(gfxObject(oldName,L"textField"));
            gfxSetString(oldName,L"text",names[player.oldTier]);
            gfxSetBool(oldName,L"visible",true);
            setIcon(L"oldRankIcon",player.oldTier);
            const auto divisionGroup = gfxObject(panel,L"divisionAnim");
            gfxInvoke(divisionGroup,L"gotoAndStop",&first,1);
            gfxSetBool(divisionGroup,L"visible",previousResultDivision_ || player.division);
            const auto oldDivision = gfxObject(divisionGroup,L"oldDivisionLabel");
            liftText(gfxObject(oldDivision,L"textField"));
            gfxSetString(oldDivision,L"text",divisionText(previousResultDivision_).c_str());
            gfxSetBool(oldDivision,L"visible",true);
            gfxSetBool(panel,L"visible",true);
        } else if (!scoreboardVisible_) {
            gfxSetBool(panel,L"visible",true);
        }
        if (width > 0 && height > 0 && label) {
            const auto parent = gfxObject(panel,L"parent");
            const auto dx = width * .468f - toStageAxis(label,0,true).first;
            const auto dy = height * .845f - toStageAxis(label,0,false).first;
            const auto scaleX = toStageAxis(parent,0,true).second;
            const auto scaleY = toStageAxis(parent,0,false).second;
            if (scaleX > 0 && std::abs(dx) > 1)
                gfxSetFloat(panel,L"x",gfxFloat(panel,L"x",0) + dx / scaleX);
            if (scaleY > 0 && std::abs(dy) > 1)
                gfxSetFloat(panel,L"y",gfxFloat(panel,L"y",0) + dy / scaleY);
        }
        if (!resultRankAnimationAt_) return;
        const auto entranceEnd = resultRankAnimationAt_ - 900;
        if (now < entranceEnd) {
            const auto t = static_cast<float>(entranceEnd - now) / 300.0f;
            gfxSetFloat(panel,L"alpha",1.0f - t * t);
            nextPoll_ = std::min(nextPoll_,now + 50);
            return;
        }
        gfxSetFloat(panel,L"alpha",1);
        if (now < resultRankAnimationAt_) {
            nextPoll_ = std::min(nextPoll_,resultRankAnimationAt_);
            return;
        }
        resultRankAnimationAt_ = 0;
        if (tier) {
            gfxInvoke(panel,L"gotoAndPlay",&animation,1);
            const auto rank = std::wstring(player.title.begin(),player.title.end());
            const auto name = gfxObject(panel,L"newRankNameLabel");
            liftText(gfxObject(name,L"textField"));
            gfxSetString(name,L"text",rank.c_str());
            gfxSetBool(name,L"visible",true);
            setIcon(L"newRankIcon",player.tier);
            setIcon(L"rankIconGlow",player.tier);
        }
        if (division) {
            const auto divisionGroup = gfxObject(panel,L"divisionAnim");
            gfxInvoke(divisionGroup,L"gotoAndPlay",&animation,1);
            const auto newDivision = gfxObject(divisionGroup,L"newDivisionLabel");
            liftText(gfxObject(newDivision,L"textField"));
            gfxSetString(newDivision,L"text",divisionText(player.division).c_str());
            gfxSetBool(newDivision,L"visible",true);
        }
    }

    void updateResult(ServerWrapper& server, std::uintptr_t stack, ULONGLONG now) {
        if (server.memory_address != resultServer_) {
            if (now < nextResultRead_) return;
            nextResultRead_ = now + 250;
            if (!loadResult()) return;
            resultServer_ = server.memory_address;
            leaveAt_ = nextResultLayout_ = 0;
            resultWidth_ = resultHeight_ = 0;
            resultLayoutAttempts_ = 0;
            resultBadges_.clear();
            resultPortraits_.clear();
            resultRankPanel_ = 0;
            resultRankAnimationAt_ = 0;
            readyRenamed_ = resultInitialized_ = resultDecorated_ = scoreboardVisible_ = false;
        }
        if (leaveAt_ && now + 750 >= leaveAt_) {
            leaveAt_ = 0;
            cvarManager->executeCommand("unreal_command \"disconnect\"");
            return;
        }
        const auto view = activeNativeMenu(stack);
        const auto label = gfxObject(view, L"nextMatchLabelTextField");
        const auto time = gfxObject(view, L"nextMatchTimeTextField");
        if (!view) return;
        // After a forfeit the game can replace Ready and the scoreboard independently.
        readyRenamed_ = renameReady(view) || readyRenamed_;
        const auto scoreboard = gfxObject(view, L"scoreboardView");
        const auto scoreboardAlpha = scoreboard ? gfxFloat(scoreboard, L"alpha", 1) : 0.f;
        const bool visible = scoreboardAlpha > 0.5f;
        const auto stage = gfxObject(view, L"stage");
        const auto width = gfxFloat(stage, L"stageWidth", 0);
        const auto height = gfxFloat(stage, L"stageHeight", 0);
        if (visible && resultDecorated_ &&
            (!gfxObject(view,L"OverhaulPostMmr0") || !gfxObject(view,L"OverhaulPostRank0"))) {
            resultDecorated_=resultInitialized_=false;
            resultLayoutAttempts_=0;
            nextResultLayout_=0;
            resultRankPanel_=0;
            resultRankAnimationAt_=0;
            cvarManager->log("Overhaul ranked: rebinding replaced native scoreboard");
        }
        syncResultRankChange(view,visible,now,width,height);
        // Take the row positions after the native entrance tween.
        if (visible && now >= nextResultLayout_) {
            if (width != resultWidth_ || height != resultHeight_) {
                resultWidth_ = width;
                resultHeight_ = height;
                resultDecorated_ = false;
                resultLayoutAttempts_ = 0;
            }
            if (!resultDecorated_ && width > 0 && height > 0 && resultLayoutAttempts_ < 12) {
                ++resultLayoutAttempts_;
                nextResultLayout_ = now + (resultLayoutAttempts_<=3?450:1800);
                const auto started = std::chrono::steady_clock::now();
                if(!resultBadges_.empty())setResultVisibility(view,false);
                layoutResult(server,scoreboard,objectProperty(objectProperty(stack,"Shell"),"DataStore"),width,height);
                resultDecorated_ = showNativeResult(view, width, height);
                if (resultDecorated_ || resultLayoutAttempts_ == 3) {
                    const auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
                        std::chrono::steady_clock::now() - started).count();
                    cvarManager->log(std::string("Overhaul ranked: ") +
                        (resultDecorated_ ? "built native result" : "native result partially available") +
                        " for " + std::to_string(resultBadges_.size()) + " players in " + std::to_string(elapsed) + " ms");
                }
            }
        }
        if (visible != scoreboardVisible_) setResultVisibility(view, visible);
        scoreboardVisible_ = visible;
        if (!leaveAt_) {
            const auto store = objectProperty(objectProperty(stack, "Shell"), "DataStore");
            if (store) {
                const int remaining = numberCell(store, "GameEvent", 0, "TimeToNextMatch");
                leaveAt_ = now + static_cast<ULONGLONG>(remaining > 0 ? std::min(remaining, 120) : 28) * 1000;
            }
        }
        if (!resultInitialized_ && visible) {
            const auto store = objectProperty(objectProperty(stack, "Shell"), "DataStore");
            if (!store) return;
            if(rankedStore_ && rankedStore_!=store)clearRankedPresentation();
            rankedStore_ = store;
            const auto titles = findFromMenu(stack,"PlayerTitles","GFxData_PlayerTitles_TA");
            const auto titleArray = field(classOf(titles),"PlayerTitles");
            const auto titleData = read<std::uintptr_t>(titleArray + 0xC8).value_or(0);
            const auto titleType = read<std::uintptr_t>(titleData + 0xC8).value_or(0);
            if (objectName(titleType) == "PlayerTitleData") {
                for (std::size_t i = 0; i < cardColorColumns_.size(); ++i)
                    cardColorColumns_[i] = read<Name>(field(titleType,i == 0 ? "Color" : "GlowColor") + 0x48)
                        .value_or(Name{-1,0});
            }
            CountParams count{findName("PlayerInfo"), 0};
            if (callOn(store, "GetRowCount", count, sizeof(count)) && count.value>0) {
                for (int row = 0; row < std::min(count.value, 16); ++row) {
                    setFlag(store, "PlayerInfo", row, "bReady", false);
                    const bool local = cell(store, "PlayerInfo", row, "bLocalPlayer").boolean != 0;
                    if(local)resultInitialized_=true;
                    if (local && titleRow_ < 0 && store == rankedStore_) {
                        const auto title = stringCell(store, "PlayerInfo", row, "XPTitle");
                        const int selected = numberCell(store, "PlayerTitles", 0, "SelectedTitle");
                        if (!title.empty() && selected >= 0 && selected < 3000) {
                            previousCardTitle_ = stringCell(store, "PlayerTitlesPlayerTitles", selected, "Text");
                            for (std::size_t i = 0; i < previousCardColors_.size(); ++i) {
                                const char* target = i == 0 ? "Color" : "GlowColor";
                                const char* source = i == 0 ? "TitleColor" : "TitleGlowColor";
                                previousCardColors_[i] = titleColorCell(store,"PlayerTitlesPlayerTitles",selected,target);
                                projectedCardColors_[i] = equippedTitleColors_[i] >= 0 ?
                                    equippedTitleColors_[i] : titleColorCell(store,"PlayerInfo",row,source);
                                if (previousCardColors_[i] != -1 && projectedCardColors_[i] != -1)
                                    setNumber(store,"PlayerTitlesPlayerTitles",selected,target,projectedCardColors_[i]);
                            }
                            if (setString(store, "PlayerTitlesPlayerTitles", "Text", title, selected)) {
                                titleRow_ = selected;
                                projectedCardTitle_ = title;
                            } else {
                                for (std::size_t i = 0; i < previousCardColors_.size(); ++i)
                                    if (previousCardColors_[i] != -1 && projectedCardColors_[i] != -1)
                                        setNumber(store,"PlayerTitlesPlayerTitles",selected,
                                            i == 0 ? "Color" : "GlowColor",previousCardColors_[i]);
                            }
                        }
                    }
                }
            }
        }
        if (label && time && leaveAt_ && gfxText(label, L"text") != L"LEAVING IN") {
            gfxSetString(label, L"text", L"LEAVING IN");
            gfxSetFloat(time, L"x", gfxFloat(label, L"x", 0) + gfxFloat(label, L"textWidth", 90) + 6);
        }
    }

    void clearCompetitiveError(std::uintptr_t store) {
        const auto value = cell(store, "Matchmaking", 0, "OnlineStatusError");
        if (value.type != 4 || value.stringValue.count <= 1 || value.stringValue.count > 1024 ||
            value.stringValue.capacity < value.stringValue.count) return;
        std::wstring original(value.stringValue.count, L'\0');
        if (!ReadProcessMemory(GetCurrentProcess(), reinterpret_cast<void*>(value.stringValue.data),
            original.data(), original.size() * sizeof(wchar_t), nullptr) || original.back() != L'\0') return;
        original.pop_back();
        if (setString(store, "Matchmaking", "OnlineStatusError", L"")) {
            previousError_ = std::move(original);
            errorStore_ = store;
        }
    }

    void restoreCompetitiveError() {
        const auto store = std::exchange(errorStore_, 0);
        if (!store) return;
        const auto current = cell(store, "Matchmaking", 0, "OnlineStatusError");
        if (current.type == 4 && current.stringValue.count <= 1)
            setString(store, "Matchmaking", "OnlineStatusError", previousError_);
        previousError_.clear();
    }

    void enableNode(std::uintptr_t store, int row) {
        const auto native = boundRow(store, "MenuTreePlaylistNode", "GFxData_MenuTreeNode_Playlist_TA", row);
        if (native) {
            std::array<unsigned char, 64> empty{};
            const auto fn = field(superOf(classOf(native)), "SetBanner");
            const auto size = read<std::uint16_t>(fn + 0x146).value_or(0);
            if (size >= 32 && size <= empty.size()) callOn(native, "SetBanner", empty, size);
        }
        setFlag(store, "MenuTreePlaylistNode", row, "bEnabled", true);
        setFlag(store, "MenuTreePlaylistNode", row, "bLocked", false);
        setNumber(store, "MenuTreePlaylistNode", row, "BannerType", 0);
        setString(store, "MenuTreePlaylistNode", "BannerTitle", L"", row);
        setString(store, "MenuTreePlaylistNode", "BannerBody", L"", row);
        // An empty string lets a recycled tile restore its localized playlist name.
        setString(store, "MenuTreePlaylistNode", "Title", L"\u00a0", row);
        setString(store, "MenuTreePlaylistNode", "SecondaryTitle", L"\u00a0", row);
    }

    bool isCompetitive(std::uintptr_t tree) {
        unsigned value = 0;
        return (callOn(tree, "IsRankedView", value, 1) || callOn(tree, "IsRankedView", value, 4)) && (value & 1);
    }

    struct PlaylistNode { Name id; int row; };
    std::optional<std::array<PlaylistNode, 3>> rankedNodes(std::uintptr_t tree) {
        const auto cls = classOf(tree);
        const auto nodesOffset = property(cls, "NodesData", sizeof(Array));
        const auto inner = read<std::uintptr_t>(field(cls, "NodesData") + 0xC8).value_or(0);
        const auto type = read<std::uintptr_t>(inner + 0xC8).value_or(0);
        const auto stride = read<int>(inner + 0x74).value_or(0);
        const auto nodeOffset = property(type, "Node", sizeof(std::uintptr_t));
        const auto idOffset = property(type, "NodeID", sizeof(Name));
        if (!nodesOffset || objectName(type) != "MenuTreeNodeData" || !nodeOffset || !idOffset ||
            stride < 32 || stride > 128 || *nodeOffset + 8 > stride || *idOffset + 8 > stride) return {};
        const auto nodes = read<Array>(tree + *nodesOffset);
        if (!nodes || nodes->count < 4 || nodes->count > 64 || nodes->capacity < nodes->count) return {};
        std::array<PlaylistNode, 3> result{};
        for (std::size_t i = 0; i < result.size(); ++i) {
            const auto cell = nodes->data + (i + 1) * stride;
            const auto id = read<Name>(cell + *idOffset);
            const auto node = read<std::uintptr_t>(cell + *nodeOffset).value_or(0);
            if (!id || id->index <= 0 || !isKind(node, "MenuTreeNode_Playlist_TA")) return {};
            const auto playlist = objectProperty(node, "Playlist");
            const auto idField = property(classOf(playlist), "Id", sizeof(int));
            const auto realPlaylist = idField ? read<int>(playlist + *idField).value_or(0) : 0;
            if (realPlaylist > 0 && realPlaylist != playlists[i]) return {};
            struct Params { Name id; int row; };
            Params args{*id, -1};
            if (!callOn(tree, "GetNodeRowIndex", args, sizeof(args)) || args.row < 0) return {};
            result[i] = {*id, args.row};
        }
        return result;
    }

    bool loadRatings() {
        const auto path = folder_ / "overhaul-ranked-ratings.tsv";
        std::error_code error;
        const auto stamp = std::filesystem::last_write_time(path, error);
        if (error || ratingsStamp_ == stamp) return false;
        std::ifstream input(path);
        std::string line;
        if (!std::getline(input, line) || line != owner_ + '\t' + std::to_string(GetCurrentProcessId())) return false;
        std::array<Rating, 3> updated{};
        for (int i = 0; i < 3 && std::getline(input, line); ++i) {
            std::istringstream row(line);
            std::string type;
            int playlist;
            Rating rating;
            if (!(row >> type >> playlist >> rating.tier >> rating.division >> rating.mmr) || type != "ranked-rating" ||
                rating.tier < 1 || rating.tier > 22 || rating.division < 0 || rating.division > 3 ||
                rating.mmr < 0 || rating.mmr > 4000) continue;
            int games,level,wins;
            if(row>>games>>level>>wins){
                if(games<0||games>10||level<0||level>8||wins<0||wins>9)continue;
                rating.placements=games;
                rating.level=level;
                rating.wins=wins;
            }
            const auto position = std::find(playlists.begin(), playlists.end(), playlist);
            if (position != playlists.end()) updated[position - playlists.begin()] = rating;
        }
        ratingsStamp_ = stamp;
        if (updated == ratings_) return false;
        ratings_ = updated;
        return true;
    }

    void renderRank(std::uintptr_t view, int slot) {
        const auto& rating = ratings_[slot];
        if (!rating.tier) return;
        constexpr const wchar_t* groups[] = {L"BRONZE", L"SILVER", L"GOLD", L"PLATINUM",
            L"DIAMOND", L"CHAMPION", L"GRAND CHAMPION"};
        constexpr const wchar_t* divisions[] = {L"I", L"II", L"III", L"IV"};
        const auto icon = gfxObject(view, L"rankIcon");
        const bool placing=rating.placements<10;
        const auto frame = L"SkillRank_" + std::to_wstring(placing?0:rating.tier);
        const auto frameArg = ScaleformValue::text(frame.c_str());
        gfxInvoke(icon, L"gotoAndStop", &frameArg, 1);
        gfxSetBool(icon, L"visible", true);
        const auto rank = gfxObject(view, L"rankTextField");
        const std::wstring label = placing ? L"UNRANKED" : rating.tier == 22 ? L"SUPERSONIC LEGEND" :
            std::wstring(groups[(rating.tier - 1) / 3]) + L" " + divisions[(rating.tier - 1) % 3];
        gfxSetString(rank, L"text", label.c_str());
        gfxSetInt(rank, L"alpha", 1);
        gfxSetBool(rank, L"visible", true);
        const auto division = gfxObject(view, L"divisionTextField");
        const auto divisionLabel = placing ? std::to_wstring(rating.placements)+L"/10 PLACEMENTS" : std::wstring(L"DIVISION ") + divisions[rating.division] +
            L" (" + std::to_wstring(rating.mmr) + L")";
        gfxSetString(division, L"text", divisionLabel.c_str());
        gfxSetInt(division, L"alpha", 1);
        gfxSetBool(division, L"visible", placing || rating.tier < 22);
        gfxSetBool(gfxObject(view, L"unrankedProgressBar"), L"visible", false);
    }

    std::uintptr_t currentPage(std::uintptr_t stack) {
        const auto active = activeNativeMenu(stack);
        auto page = gfxObject(active, L"currentPageView");
        if (!page) page = gfxObject(active, L"m_currentPageView");
        if (!page) {
            auto focus = gfxObject(active, L"currentFocus");
            for (int depth = 0; focus && !page && depth < 8; ++depth, focus = gfxObject(focus, L"parent"))
                if (gfxObject(focus, L"playTileList")) page = focus;
        }
        return page;
    }

    std::uintptr_t attachRankClip(std::uintptr_t parent, const wchar_t* name, const wchar_t* symbol = L"PlaylistNodeViewMovie") {
        if (const auto existing = gfxObject(parent, name)) return existing;
        if (objectName(classOf(parent)) != "GFxObject") return 0;
        const auto symbolLength = static_cast<int>(std::wcslen(symbol) + 1);
        const int length = static_cast<int>(std::wcslen(name) + 1);
        struct Attach { Array symbol, name; int depth, pad; std::uintptr_t type, result; };
        Attach args{{reinterpret_cast<std::uintptr_t>(symbol), symbolLength, symbolLength},
            {reinterpret_cast<std::uintptr_t>(name), length, length}, -1, 0, 0, 0};
        const auto fn = field(classOf(parent), "AttachMovie");
        if (property(fn, "symbolname", sizeof(Array)) != 0 ||
            property(fn, "instancename", sizeof(Array)) != offsetof(Attach, name) ||
            property(fn, "Depth", sizeof(int)) != offsetof(Attach, depth) ||
            property(fn, "ReturnValue", sizeof(std::uintptr_t)) != offsetof(Attach, result)) return 0;
        return callOn(parent, "AttachMovie", args, sizeof(args)) && gfxObject(args.result, L"stage")
            ? args.result : 0;
    }

    struct Grid { int left, top, width, height, cardWidth, cardHeight; };
    std::optional<Grid> grid(std::uintptr_t tiles) {
        const auto width = gfxInt(tiles, L"rowWidth").value_or(0);
        const auto height = gfxInt(tiles, L"columnHeight").value_or(0);
        if (width <= 0 || height <= 0) return {};
        const auto padding = gfxObject(tiles, L"padding");
        const auto margin = gfxInt(tiles, L"margin").value_or(0);
        const auto horizontal = gfxInt(padding, L"horizontal").value_or(0);
        // EnhancedTileList includes the gaps in width and height. Remove
        // those gaps to recover the bounds of the native artwork.
        const int row = gfxInt(tiles, L"rowCount").value_or(2);
        const int column = gfxInt(tiles, L"columnCount").value_or(2);
        const int cardWidth = gfxInt(tiles, L"width").value_or(width * row)
            - width * (row - 1) - horizontal;
        const int cardHeight = gfxInt(tiles, L"height").value_or(height * column)
            - height * (column - 1);
        return Grid{margin + gfxInt(padding, L"left").value_or(0),
            margin + gfxInt(padding, L"top").value_or(0), width, height,
            std::clamp(cardWidth, width - 95, width), std::clamp(cardHeight, height - 60, height)};
    }

    std::uintptr_t rowContainer(std::uintptr_t tiles, int slot) {
        return gfxObject(tiles, slot == 2 ? L"bottomRowContainer" : L"container");
    }

    int mouseTile(std::uintptr_t tiles) {
        const auto geometry = grid(tiles);
        if (!geometry) return -1;
        for (int slot = 0; slot < 3; ++slot) {
            const auto row = rowContainer(tiles, slot);
            const auto x = gfxInt(row, L"mouseX");
            const auto y = gfxInt(row, L"mouseY");
            if (!x || !y) continue;
            const int left = geometry->left + (slot == 1 ? geometry->width : 0);
            const int top = slot == 2 ? 0 : geometry->top;
            if (*x >= left && *x < left + geometry->cardWidth &&
                *y >= top && *y < top + geometry->cardHeight) return slot;
        }
        return -1;
    }

    bool setElement(std::uintptr_t array, int index, std::uintptr_t object) {
        struct Params { int index, pad; std::uintptr_t object; };
        Params args{index, 0, object};
        return object && callOn(array, "SetElementObject", args, sizeof(args));
    }

    std::pair<float, float> toStageAxis(std::uintptr_t object, float position, bool horizontal) {
        float scale = 1.0f;
        for (int depth = 0; object && depth < 16; ++depth) {
            const auto localScale = gfxFloat(object, horizontal ? L"scaleX" : L"scaleY", 1.0f);
            position = gfxFloat(object, horizontal ? L"x" : L"y", 0.0f) + position * localScale;
            scale *= localScale;
            object = gfxObject(object, L"parent");
        }
        return {position, scale};
    }

    std::pair<float, float> toStageX(std::uintptr_t object, float x) {
        return toStageAxis(object, x, true);
    }
    void centerTiles(std::uintptr_t anchor, std::uintptr_t tiles) {
        const auto art = grid(tiles);
        const auto stage = gfxObject(tiles, L"stage");
        const auto stageWidth = gfxFloat(stage, L"stageWidth", 0);
        if (!art || stageWidth < 320) return;
        const auto upper = rowContainer(tiles, 0);
        const auto lower = rowContainer(tiles, 2);
        const float localCenter = art->left + (art->width + art->cardWidth) * 0.5f;
        const float upperCenter = gfxFloat(upper, L"x", 0) +
            localCenter * gfxFloat(upper, L"scaleX", 1);
        const float lowerInset = (art->left + art->cardWidth * 0.5f) * gfxFloat(lower, L"scaleX", 0.9f);
        gfxSetFloat(lower, L"x", upperCenter - lowerInset);

        const auto center = toStageX(upper, localCenter).first;
        const auto parentScale = toStageX(gfxObject(anchor, L"parent"), 0).second;
        const auto difference = stageWidth * 0.5f - center;
        if (parentScale > 0.1f && std::abs(difference) < stageWidth * 0.35f && std::abs(difference) > 0.5f)
            gfxSetFloat(anchor, L"x", gfxFloat(anchor, L"x", 0) + difference / parentScale);
    }

    bool layoutTiles(std::uintptr_t page, std::uintptr_t tiles, std::uintptr_t source, int length) {
        const auto holder = gfxObject(page, L"playTileListContainer");
        const auto anchor = holder ? holder : tiles;
        if (length == 3 && gfxInt(tiles, L"rowCount") == 2 && gfxInt(tiles, L"columnCount") == 2 &&
            gfxInt(tiles, L"rowWidth") == 365) {
            centerTiles(anchor, tiles);
            return true;
        }
        const float nativeX = gfxFloat(anchor, L"x", 0);
        const int beforeWidth = gfxInt(tiles, L"width").value_or(0);
        const int beforeRows = gfxInt(tiles, L"rowCount").value_or(4);
        const std::array first{gfxElementObject(source, 0), gfxElementObject(source, 1), gfxElementObject(source, 2)};
        if (std::find(first.begin(), first.end(), 0) != first.end()) return false;
        // The native branch emits Standard, Doubles and Duel in this order.
        const bool reversed = gfxInt(first[0], L"RowIndex").value_or(-1) == 3;
        if (!reversed && (!setElement(source, 0, first[2]) || !setElement(source, 2, first[0]))) return false;
        if (length > 3) {
            const ScaleformValue trim[]{ScaleformValue::whole(3), ScaleformValue::whole(length - 3)};
            gfxInvoke(source, L"splice", trim, 2);
            if (gfxInt(source, L"length").value_or(length) != 3 && !gfxSetInt(source, L"length", 3))
                return false;
        }
        gfxSetInt(tiles, L"rowWidth", 365);
        gfxSetInt(tiles, L"columnHeight", 228);
        gfxSetInt(tiles, L"rowCount", 2);
        gfxSetInt(tiles, L"columnCount", 2);
        if (gfxInt(tiles, L"selectedIndex").value_or(-1) >= 3) gfxSetInt(tiles, L"selectedIndex", 0);
        // CoreList.removeRenderers only removes children of its top row.
        // Remove the previous bottom row before rebuilding both rows.
        gfxInvoke(rowContainer(tiles, 2), L"removeChildren", nullptr, 0);
        gfxInvoke(source, L"invalidate", nullptr, 0);
        gfxInvoke(tiles, L"invalidateRenderers", nullptr, 0);
        gfxInvoke(tiles, L"validateNow", nullptr, 0);
        if (gfxInt(source, L"length").value_or(0) != 3) return false;
        if (beforeRows > 2 && beforeWidth > 0) {
            const auto width = gfxInt(tiles, L"width").value_or(0);
            const float scale = gfxFloat(anchor, L"scaleX", 1);
            if (width > 0) gfxSetFloat(anchor, L"x", nativeX + (beforeWidth - width) * scale * 0.5f);
        }
        centerTiles(anchor, tiles);
        return true;
    }

    void suppressNativeTileLabels(std::uintptr_t tiles) {
        // The list can recreate its renderers on a page transition, even if its data is unchanged.
        const auto provider=gfxObject(tiles,L"dataProvider");
        if(gfxInt(provider,L"length").value_or(0)==3){
            for(int i=0;i<3;++i){
                const auto data=gfxElementObject(provider,i);
                for(const auto key:{L"Title",L"SecondaryTitle"}){
                    if(!gfxText(data,key).empty() && gfxText(data,key)!=L"\u00a0")
                        gfxSetString(data,key,L"\u00a0");
                }
            }
        }
        for (const auto* key : {L"_renderers", L"renderers", L"m_renderers"}) {
            const auto renderers = gfxObject(tiles,key);
            const int count = gfxInt(renderers,L"length").value_or(0);
            if (count < 3 || count > 32) continue;
            for (int i = 0; i < count; ++i) {
                const auto renderer = gfxElementObject(renderers,i);
                if(!renderer)continue;
                for(const auto owner:{renderer,gfxObject(renderer,L"baseElements")}){
                if(!owner)continue;
                for (const auto* label : {L"titleTextField",L"teamSizeTextField",L"secondaryTitleTextField",
                        L"rankTextField",L"divisionTextField"}) {
                    const auto field = gfxObject(owner,label);
                    if(field){
                        if(!gfxText(field,L"text").empty())gfxSetString(field,L"text",L"");
                        if(gfxBool(field,L"visible"))gfxSetBool(field,L"visible",false);
                        if(gfxFloat(field,L"alpha",0)>0)gfxSetFloat(field,L"alpha",0);
                    }
                }
                }
            }
        }
    }

    std::wstring rankClipName(int slot) {
        return L"OverhaulCareerRank" + std::to_wstring(slot);
    }

    void cardText(std::uintptr_t clip, int slot, const Grid& geometry, bool hovered) {
        constexpr const wchar_t* modes[] = {L"1v1", L"2v2", L"3v3"};
        constexpr const wchar_t* names[] = {L"DUEL", L"DOUBLES", L"STANDARD"};
        const auto& rating = ratings_[2 - slot];
        const auto format = gfxObject(clip, L"teamSizeTextField");
        const auto title = gfxObject(clip, L"titleTextField");
        const auto rank = gfxObject(clip, L"rankTextField");
        const auto division = gfxObject(clip, L"divisionTextField");
        const auto badge = gfxObject(clip, L"rankIcon");
        const bool placing=rating.placements<10;
        const auto line = placing ? L"UNRANKED  "+std::to_wstring(rating.placements)+L"/10" :
            std::wstring(names[slot]) + (rating.tier ? L" " + std::to_wstring(rating.mmr) : L"");
        gfxSetString(format, L"text", modes[slot]);
        gfxSetString(title, L"text", line.c_str());
        gfxSetBool(format, L"visible", true);
        gfxSetBool(title, L"visible", true);
        gfxSetInt(format, L"alpha", 1);
        gfxSetInt(title, L"alpha", 1);
        if (rating.tier) renderRank(clip, 2 - slot);
        const bool showRank = hovered && rating.tier > 0;
        const bool showDivision = showRank && (placing||rating.tier < 22);
        gfxSetBool(title,L"visible",!showRank);
        if(showRank)gfxSetString(title,L"text",L"");
        else{
            gfxSetString(rank,L"text",L"");
            gfxSetString(division,L"text",L"");
        }
        for(const auto parent:{clip,gfxObject(clip,L"baseElements")}){
            gfxSetBool(gfxObject(parent,L"secondaryTitleTextField"),L"visible",false);
            if(parent!=clip)gfxSetBool(gfxObject(parent,L"titleTextField"),L"visible",false);
        }
        const int bottom = geometry.cardHeight;
        // Keep the 48-unit gap between the format and the next visible line.
        const int rise = showDivision ? 43 - 30 : 0;
        gfxSetInt(format, L"x", 11);
        // The small italic fields have a wider visible inset than teamSizeTextField.
        for (const auto field : {title, rank, division}) gfxSetInt(field, L"x", 6);
        gfxSetInt(format, L"y", bottom - 78 - rise);
        gfxSetInt(title, L"y", bottom - 30 - rise);
        gfxSetInt(rank, L"y", bottom - (showDivision ? 43 : 23));
        gfxSetInt(division, L"y", bottom - 26);
        // The native emblem is anchored near its centre. Preserve its scale.
        gfxSetInt(badge, L"x", geometry.cardWidth - 91);
        gfxSetInt(badge, L"y", bottom - 73);
        gfxSetBool(badge, L"visible", rating.tier > 0);
        gfxSetBool(rank, L"visible", showRank);
        gfxSetBool(division, L"visible", showDivision);
    }

    void setHover(std::uintptr_t tiles, int slot) {
        if (hoveredSlot_ == slot) return;
        suppressNativeTileLabels(tiles);
        const auto geometry = grid(tiles);
        if (!geometry) return;
        for (int index=0; index<3; ++index) {
            const auto name = rankClipName(index);
            const auto clip = gfxObject(rowContainer(tiles, index), name.c_str());
            if (clip) cardText(clip, index, *geometry, index == slot);
            else { layoutDirty_ = true; nextLayout_ = 0; }
        }
        hoveredSlot_ = slot;
        if (countersPage_) showPopulation(countersPage_, slot);
    }

    void rollPopulation() {
        const auto now = std::time(nullptr);
        std::tm local{};
        localtime_s(&local, &now);
        std::mt19937 random(static_cast<unsigned>(now / 300));
        std::uniform_int_distribution<int> spread(-6500, 6500);
        const int peak = std::max(0, 10 - std::abs(local.tm_hour - 20));
        people_[0] = 78000 + peak * 11500 + spread(random);
        people_[1] = people_[0] * std::uniform_int_distribution<int>(3, 5)(random) / 100;
        people_[2] = people_[0] * std::uniform_int_distribution<int>(21, 28)(random) / 100;
        people_[3] = people_[0] * std::uniform_int_distribution<int>(13, 17)(random) / 100;
        displayedSlot_ = -2;
    }

    std::uintptr_t rewardStore_=0;
    std::array<int,4> oldReward_{}, appliedReward_{};
    static constexpr std::array rewardFields{"Level","Wins","WinsRequired","bCanProgress"};
    int rewardField(std::uintptr_t store,int i){
        if(i!=3)return numberCell(store,"SeasonReward",0,rewardFields[i]);
        const auto value=cell(store,"SeasonReward",0,rewardFields[i]);
        return value.type==5 ? int(value.boolean!=0) : -1;
    }
    void writeReward(std::uintptr_t store,int i,int value){
        if(i==3)setFlag(store,"SeasonReward",0,rewardFields[i],value!=0);
        else setNumber(store,"SeasonReward",0,rewardFields[i],value);
    }
    void restoreReward(){
        const auto store=std::exchange(rewardStore_,0);
        if(!store||!isKind(store,"GFxDataStore_X"))return;
        for(int i=0;i<4;i++)if(rewardField(store,i)==appliedReward_[i])
            writeReward(store,i,oldReward_[i]);
    }
    void syncReward(std::uintptr_t store){
        if(!isKind(store,"GFxDataStore_X")||!ratings_[0].tier)return;
        if(store!=rewardStore_){
            restoreReward();
            for(int i=0;i<4;i++){
                oldReward_[i]=rewardField(store,i);
                if(oldReward_[i]<0)return;
            }
            rewardStore_=store;
        }
        const auto level=ratings_[0].level;
        const bool eligible=std::any_of(ratings_.begin(),ratings_.end(),[&](const Rating& r){
            return r.placements==10 && r.tier>level*3;
        });
        appliedReward_={level,level==8?10:ratings_[0].wins,10,int(eligible)};
        for(int i=0;i<4;i++)if(rewardField(store,i)!=appliedReward_[i])
            writeReward(store,i,appliedReward_[i]);
    }
    void setPopulationTotal(std::uintptr_t store) {
        const auto current = numberCell(store, "Matchmaking", 0, "TotalPopulation");
        if (current == people_[0]) return;
        if (current >= 0 && setNumber(store, "Matchmaking", 0, "TotalPopulation", people_[0])) {
            populationStore_ = store;
            savedPopulation_ = current;
        }
    }

    void restorePopulation() {
        restoreReward();
        const auto store = std::exchange(populationStore_, 0);
        const auto prior = std::exchange(savedPopulation_, -1);
        if (store && prior >= 0 && numberCell(store, "Matchmaking", 0, "TotalPopulation") == people_[0])
            setNumber(store, "Matchmaking", 0, "TotalPopulation", prior);
    }

    void writeCounter(std::uintptr_t field, const std::wstring& value) {
        const auto length = gfxInt(field, L"length");
        if (length && *length >= 0) {
            const ScaleformValue replace[]{ScaleformValue::whole(0), ScaleformValue::whole(*length),
                ScaleformValue::text(value.c_str())};
            if (gfxInvoke(field, L"replaceText", replace, 3) &&
                gfxInt(field, L"length") == static_cast<int>(value.size())) return;
        }
        const auto text = ScaleformValue::text(value.c_str());
        constexpr wchar_t member[] = L"text";
        struct Params { Array member; ScaleformValue value; };
        Params args{{reinterpret_cast<std::uintptr_t>(member), std::size(member), std::size(member)}, text};
        if (objectName(classOf(field)) == "GFxObject" && !callOn(field, "Set", args, sizeof(args)))
            gfxSetString(field, L"text", value.c_str());
    }

    void showPopulation(std::uintptr_t page, int slot) {
        const auto number = std::to_wstring(slot >= 0 && slot < 3 ? people_[slot + 1] :
            people_[1] + people_[2] + people_[3]);
        const auto total = std::to_wstring(people_[0]);
        const auto online = gfxObject(page, L"populationNumberTextField");
        const auto playlist = gfxObject(page, L"playlistPopulationNumberTextField");
        writeCounter(online, total);
        writeCounter(playlist, number);
        displayedSlot_ = slot;
    }

    bool updateCompetitive(std::uintptr_t tree, std::uintptr_t page, std::uintptr_t tiles,
            std::uintptr_t source, int length) {
        const auto store = objectProperty(objectProperty(tree, "Shell"), "DataStore");
        const bool entering = tree_ != tree;
        if (entering || nodesDirty_) {
            const auto nodes = rankedNodes(tree);
            if (!nodes || !isKind(store, "GFxDataStore_X")) return false;
            tree_ = tree;
            localNodes_.clear();
            for (int i = 0; i < 3; ++i) {
                const auto id = (*nodes)[i].id;
                localNodes_.emplace(std::make_pair(id.index, id.number), 3 - i);
                nodeRows_[i] = (*nodes)[i].row;
                enableNode(store, nodeRows_[i]);
            }
            if (entering) {
                restorePopulation();
                rollPopulation();
            }
            setPopulationTotal(store);
            clearCompetitiveError(store);
            nodesDirty_ = false;
        }
        syncReward(store);
        if (length < 3 || length > 32 || !layoutTiles(page, tiles, source, length)) return false;
        tiles_ = tiles;
        suppressNativeTileLabels(tiles);
        nextHover_ = 0;
        gfxSetBool(gfxObject(page, L"errorPlaylistLabel"), L"visible", false);
        const auto geometry = grid(tiles);
        int decorated = 0;
        if (geometry) {
            const int active = mouseTile(tiles);
            for (int i = 0; i < 3; ++i) {
                const auto name = rankClipName(i);
                const auto clip = attachRankClip(rowContainer(tiles, i), name.c_str());
                if (!clip) continue;
                gfxInvoke(clip, L"validateNow", nullptr, 0);
                gfxSetBool(clip, L"visible", true);
                gfxSetInt(clip, L"x", geometry->left + (i == 1 ? geometry->width : 0));
                gfxSetInt(clip, L"y", i == 2 ? 0 : geometry->top);
                gfxSetBool(clip, L"mouseChildren", false);
                gfxSetBool(clip, L"mouseEnabled", false);
                gfxSetBool(clip, L"tabEnabled", false);
                for (const auto* element : {L"banner", L"opaqueOverlay", L"backgroundSelected", L"selectedIcon",
                        L"lockIcon", L"lockTextField", L"actionTextField",
                        L"secondaryTitleTextField", L"mmrMC", L"engagementEvent"})
                    gfxSetBool(gfxObject(clip, element), L"visible", false);
                gfxSetBool(gfxObject(gfxObject(clip, L"baseElements"), L"engagementEvent"), L"visible", false);
                cardText(clip, i, *geometry, active == i);
                if (gfxObject(clip, L"rankIcon")) ++decorated;
            }
            hoveredSlot_ = active;
        }
        countersPage_ = page;
        showPopulation(page, hoveredSlot_ >= 0 ? hoveredSlot_ : gfxInt(tiles, L"selectedIndex").value_or(-1));
        if (!menuLogged_ && decorated == 3) {
            menuLogged_ = true;
            cvarManager->log("Overhaul ranked: Competitive ready; native rank clips=" + std::to_string(decorated));
        }
        return decorated == 3;
    }

    void queue(int mode) {
        const auto now = GetTickCount64();
        if (mode < 1 || mode > 3 || owner_.empty() || !phase_.empty() || now < requestUntil_ ||
            !session().starts_with(owner_ + '\t')) return;
        if (sendRequest(owner_, "ranked-queue", mode)) {
            requestUntil_ = now + 1500;
            cvarManager->log("Overhaul ranked: forwarded local Competitive tile " + std::to_string(mode));
        }
    }

    void parkSimulationButton(std::uintptr_t view) {
        if (!view) return;
        gfxSetBool(view,L"visible",false);
        gfxSetBool(view,L"mouseEnabled",false);
        gfxSetBool(view,L"tabEnabled",false);
        gfxSetFloat(view,L"alpha",0.0f);
        gfxSetInt(view,L"y",-10000);
    }

    void clearSimulationResult() {
        simResultText_.clear();
    }

    void syncSimulationResult(ULONGLONG now,bool geometryChanged) {
        const auto view=simButtons_[0].view;
        if (!view) { clearSimulationResult(); return; }
        const std::string status=!simRankedMenu_ && now<simRankedUntil_ ? simRankedStatus_ : "";
        const auto playlist=std::to_wstring(simRankedMode_)+L"V"+std::to_wstring(simRankedMode_);
        const auto cacheKey=status+":"+std::to_string(simRankedMode_);
        if (!geometryChanged && simResultText_==cacheKey) return;
        int wins{},losses{};
        char w{},separator{},l{};
        std::istringstream input(status);
        const bool finished=(input >> wins >> w >> separator >> losses >> l) &&
            w=='W' && separator=='/' && l=='L' && wins>=0 && losses>=0 &&
            wins<=10 && losses<=10 && wins+losses<=10 && wins+losses>0;
        const std::wstring label=finished ? std::to_wstring(wins)+L" W / "+std::to_wstring(losses)+L" L" :
            status=="SIMULATING..." ? L"SIMULATING..." : status.empty() ? L"SIMULATE RANKED  "+playlist : L"CHECK PARTY SIZE";
        gfxSetString(view,L"label",label.c_str());
        gfxInvoke(view,L"validateNow",nullptr,0);
        gfxSetInt(view,L"width",290);
        auto field=gfxObject(view,L"textField");
        if (!field) field=gfxObject(view,L"labelTextField");
        if (field && finished) {
            const auto colored=L"<font color='#83FFBC'>"+std::to_wstring(wins)+L" W</font> / <font color='#FF737D'>"+std::to_wstring(losses)+L" L</font>";
            gfxSetString(field,L"htmlText",colored.c_str());
        } else if (field) gfxSetString(field,L"text",label.c_str());
        simResultText_=cacheKey;
    }

    void syncRankedSimulation(std::uintptr_t page, std::uintptr_t tiles, ULONGLONG now) {
        if (!page || !phase_.empty()) {
            if (!simResultText_.empty()) clearSimulationResult();
            return;
        }
        RECT client{};
        GetClientRect(GetForegroundWindow(), &client);
        const bool newPage = page != simRankedPage_;
        const bool geometryChanged = newPage || client.right != simClient_.right ||
            client.bottom != simClient_.bottom;
        if (geometryChanged) {
            const auto stage = gfxObject(page,L"stage");
            const auto width = gfxFloat(stage,L"stageWidth",0);
            const auto height = gfxFloat(stage,L"stageHeight",0);
            const auto [originX,scaleX] = toStageAxis(page,0,true);
            const auto [originY,scaleY] = toStageAxis(page,0,false);
            if (width <= 0 || height <= 0 || scaleX <= 0 || scaleY <= 0) return;
            if (newPage) {
                for (const auto& button : simButtons_) parkSimulationButton(button.view);
                clearSimulationResult();
                simRenderedCount_ = 0;
                simButtons_ = {};
                simPressedButton_ = -1;
                simRankedMenu_ = 0;
            }
            simRankedPage_ = page;
            simClient_ = client;
            simWidth_ = width;
            simHeight_ = height;
            simOriginX_ = originX;
            simOriginY_ = originY;
            simScaleX_ = scaleX;
            simScaleY_ = scaleY;
            simX_ = int((width*.5f-originX)/scaleX)-145;
            simY_ = int((height*.81f-originY)/scaleY);
        }
        const bool menu = simRankedMenu_ != 0;
        const auto selected = gfxInt(tiles,L"selectedIndex").value_or(-1);
        if (!menu && selected >= 0 && selected < 3) simRankedMode_ = displayModes[selected];
        const auto file = folder_ / "overhaul-ranked-sim.txt";
        if (simRankedPoll_ && now >= simRankedPoll_) {
            std::ifstream input(file);
            std::string token,result;
            if (std::getline(input,token,'\t') && token == owner_ && std::getline(input,result) && result.size() < 90) {
                simRankedStatus_ = result;
                simRankedUntil_ = now + 3500;
                simRankedPoll_ = 0;
            } else simRankedPoll_ = now < simRankedUntil_ ? now + 250 : 0;
        }
        const auto button = [&](int index,const std::wstring& label,int offset,int width,bool shown,bool enabled) {
            auto& cache = simButtons_[index];
            if (!shown && !cache.view) return;
            const auto name = simButtonNames_[index];
            const bool fresh = !cache.view;
            if (fresh) cache.view = attachRankClip(page,name,L"NewBasicMenuButtonWithIcon");
            if (!cache.view) return;
            const auto view = cache.view;
            const int left = simX_ + offset;
            const bool visibilityChanged = fresh || cache.shown != shown;
            if (fresh || cache.left != left) gfxSetInt(view,L"x",left);
            if (fresh) {
                if (gfxText(view,L"label") != label) {
                    gfxSetString(view,L"label",label.c_str());
                    gfxInvoke(view,L"validateNow",nullptr,0);
                }
                gfxSetInt(view,L"width",width);
                cache.height = gfxInt(view,L"height").value_or(0);
            }
            if (!shown && visibilityChanged) parkSimulationButton(view);
            if (shown && (visibilityChanged || geometryChanged)) {
                gfxSetInt(view,L"y",simY_);
                gfxSetFloat(view,L"alpha",1.0f);
                gfxSetBool(view,L"visible",true);
            }
            if (shown && (visibilityChanged || cache.enabled != enabled)) {
                gfxSetBool(view,L"enabled",enabled);
                gfxSetBool(view,L"mouseEnabled",enabled);
                gfxSetBool(view,L"focusable",enabled);
                gfxSetBool(view,L"tabEnabled",enabled);
            }
            cache.left = left;
            cache.width = width;
            cache.shown = shown;
            cache.enabled = enabled;
        };
        button(0,L"SIMULATE RANKED",0,290,!menu,now>=simRankedUntil_);
        button(1,L"-",0,50,menu,simRankedCount_>1);
        button(2,L"SIMULATE",55,135,menu,true);
        button(3,L"+",195,45,menu,simRankedCount_<10);
        button(4,L"X",245,45,menu,true);
        if (menu && (simRenderedCount_ != simRankedCount_ || geometryChanged)) {
            simRenderedCount_ = simRankedCount_;
            const auto view=simButtons_[2].view;
            auto label=gfxObject(view,L"textField");
            if (!label) label=gfxObject(view,L"labelTextField");
            const auto text=std::to_wstring(simRankedMenu_)+L"V"+std::to_wstring(simRankedMenu_)+L"  x "+std::to_wstring(simRankedCount_);
            if (!gfxSetString(label,L"text",text.c_str())) {
                gfxSetString(view,L"label",text.c_str());
                gfxInvoke(view,L"validateNow",nullptr,0);
                gfxSetInt(view,L"width",135);
            }
        }
        syncSimulationResult(now,geometryChanged);
    }

    int rankedSimulationHit(std::uintptr_t page, HWND window, bool controller = false) {
        if (page != simRankedPage_ || !phase_.empty()) return -1;
        POINT point{};
        RECT client{};
        if (!controller && (!GetCursorPos(&point) || !ScreenToClient(window,&point) ||
            !GetClientRect(window,&client) || !PtInRect(&client,point))) return -1;
        for (int i = 0; i < int(simButtons_.size()); ++i) {
            const auto& button = simButtons_[i];
            if (!button.view || !button.shown || !button.enabled) continue;
            if (controller) {
                if (gfxInt(button.view,L"focused").value_or(0)>0 || gfxBool(button.view,L"focused")) return i;
                continue;
            }
            const float x = (point.x * simWidth_ / client.right - simOriginX_) / simScaleX_;
            const float y = (point.y * simHeight_ / client.bottom - simOriginY_) / simScaleY_;
            if (x >= button.left && x < button.left + button.width &&
                y >= simY_ && y < simY_ + button.height) return i;
        }
        return -1;
    }

    bool rankedSimulationClick(std::uintptr_t page, int action) {
        const auto now = GetTickCount64();
        if (action == 0) {
            simRenderedCount_=0;
            simRankedMenu_=simRankedMode_;
            simRankedCount_=1;
        } else if (action == 1) --simRankedCount_;
        else if (action == 3) ++simRankedCount_;
        else if (action == 4) simRankedMenu_=0;
        else if (action == 2 && now>=simRankedUntil_ && session().starts_with(owner_+'\t')) {
            std::error_code error;
            std::filesystem::remove(folder_/"overhaul-ranked-sim.txt",error);
            if (!error && sendRequest(owner_,"ranked-simulate",simRankedMenu_*100+simRankedCount_)) {
                simRankedStatus_="SIMULATING...";
                simRankedUntil_=now+8000;
                simRankedPoll_=now+250;
                simRankedMenu_=0;
            }
        } else return false;
        syncRankedSimulation(page,tiles_,now);
        return true;
    }

    void handleInputs() {
        DWORD process = 0;
        const auto window = GetForegroundWindow();
        GetWindowThreadProcessId(window, &process);
        const bool mouse = process == GetCurrentProcessId() && (GetAsyncKeyState(VK_LBUTTON) & 0x8000);
        const bool accept = process == GetCurrentProcessId() &&
            ((GetAsyncKeyState(VK_RETURN) & 0x8000) ||
             (confirmKeys_[0] > 0 && gameWrapper->IsKeyPressed(confirmKeys_[0])) ||
             (confirmKeys_[1] > 0 && gameWrapper->IsKeyPressed(confirmKeys_[1])));
        const bool edge = mouse != mouseDown_ || (accept && !acceptDown_);
        const auto stack = (edge && tree_ && !owner_.empty() && offline())
            ? gameWrapper->GetMenuStack() : MenuStackWrapper(0);
        if (stack && isCompetitive(tree_)) {
            const auto page = currentPage(stack.memory_address);
            const auto live = gfxObject(page, L"playTileList");
            if (live) {
                if (mouse != mouseDown_) {
                    const auto action = rankedSimulationHit(page,window);
                    if (mouse) {
                        simPressedButton_ = action;
                        pressedTile_ = action < 0 && !simRankedMenu_ ? mouseTile(live) : -1;
                    } else {
                        const int pressed = std::exchange(simPressedButton_, -1);
                        const int tile = std::exchange(pressedTile_, -1);
                        if (pressed >= 0 && pressed == action) rankedSimulationClick(page,action);
                        else if (action < 0 && !simRankedMenu_ && tile >= 0 && tile == mouseTile(live))
                            queue(displayModes[tile]);
                    }
                }
                if (accept && !acceptDown_) {
                    const auto slot = gfxInt(live, L"selectedIndex").value_or(-1);
                    const int action = rankedSimulationHit(page,window,true);
                    if (!rankedSimulationClick(page,action) && !simRankedMenu_ && slot >= 0 && slot < 3)
                        queue(displayModes[slot]);
                }
            }
        } else if (mouse != mouseDown_) pressedTile_ = simPressedButton_ = -1;
        POINT position{};
        const auto now = GetTickCount64();
        if (now >= nextHover_ && GetCursorPos(&position)) {
            const int selection = gfxInt(tiles_,L"selectedIndex").value_or(-1);
            const bool selectionChanged = selection != lastSelectedSlot_;
            lastSelectedSlot_ = selection;
            const bool focused = process == GetCurrentProcessId();
            const bool moved = !nextHover_ || position.x != pointer_.x || position.y != pointer_.y ||
                focused != hoverFocused_;
            pointer_ = position;
            hoverFocused_ = focused;
            nextHover_ = now + 90;
            if (selectionChanged && focused && selection>=0 && selection<3 && !mouse && !moved) {
                setHover(tiles_, selection);
            } else if (moved) {
                RECT client{};
                const bool inside = focused && ScreenToClient(window,&position) &&
                    GetClientRect(window,&client) && PtInRect(&client,position);
                const int hit = inside ? mouseTile(tiles_) : -1;
                setHover(tiles_, focused && hit<0 && selectionChanged && selection>=0 && selection<3 ? selection : hit);
            } else if (focused && selectionChanged && (selection<0 || selection>=3)) {
                setHover(tiles_,-1);
            }
        }
        mouseDown_ = mouse;
        acceptDown_ = accept;
    }

    void syncQueue(std::uintptr_t stack) {
        std::string next;
        std::ifstream input(folder_ / "overhaul-ranked-queue.tsv");
        std::string queueOwner, pid;
        if (!owner_.empty() && std::getline(input, queueOwner, '\t') && std::getline(input, pid, '\t') &&
            queueOwner == owner_ && pid == std::to_string(GetCurrentProcessId())) std::getline(input, next);
        if (next != "searching" && next != "ready") next.clear();
        if (next.empty()) queueTravelling_ = false;
        if (queueTravelling_) return;
        if (next == phase_) return;
        if (applyQueueBanner(stack, !next.empty())) phase_ = next;
    }

    bool applyQueueBanner(std::uintptr_t stack, bool searching) {
        const auto store = objectProperty(objectProperty(stack, "Shell"), "DataStore");
        if (!setString(store, "OnlineMatchStatus", "SearchState",
                       searching ? L"SEARCHING" : L"NONE", 0)) return false;
        // StatusOwner is deliberately left at None. The local queue never
        // calls the online matchmaking owner's cancel operation.
        return setFlag(store, "OnlineMatchStatus", 0, "bSearching", searching);
    }

    void resetMenu() {
        for (const auto& button : simButtons_) parkSimulationButton(button.view);
        tiles_ = tree_ = 0;
        simRankedPage_ = 0;
        clearSimulationResult();
        simRenderedCount_ = 0;
        simButtons_ = {};
        simPressedButton_ = -1;
        simRankedMenu_ = 0;
        localNodes_.clear();
        pressedTile_ = hoveredSlot_ = lastSelectedSlot_ = -1;
        nextHover_ = 0;
        countersPage_ = 0;
        layoutDirty_ = nodesDirty_ = true;
        menuLogged_ = false;
        nextLayout_ = nextNodeCheck_ = 0;
    }

    void playAgain(std::uintptr_t data, void* parameters, const std::weak_ptr<int>& life) {
        if (!readyRenamed_ || !resultMode_ || resultOwner_.empty() || gameWrapper->IsInOnlineGame()) return;
        auto server = gameWrapper->GetGameEventAsServer();
        if (!server || server.memory_address != resultServer_ || !server.GetbMatchEnded()) return;

        // The native menu calls SetReadyToPlay(true, true). Neutralize both
        // input flags independently of the transition back to the menu.
        if (parameters) {
            std::uintptr_t function = 0;
            auto cls = classOf(data);
            for (unsigned depth = 0; cls && !function && depth < 16; ++depth, cls = superOf(cls))
                function = field(cls, "SetReadyToPlay");
            const auto paramSize = read<std::uint16_t>(function + 0x146).value_or(0);
            const auto ready = property(function, "bReady", 4);
            const auto all = property(function, "bReadyAllLocalPlayers", 4);
            if (ready && all && *ready + 4 <= paramSize && *all + 4 <= paramSize) {
                auto* args = static_cast<unsigned char*>(parameters);
                *reinterpret_cast<std::uint32_t*>(args + *ready) = 0;
                *reinterpret_cast<std::uint32_t*>(args + *all) = 0;
            } else if (paramSize == 8) {
                // The shipped callback has two 32-bit Unreal bool arguments.
                auto* args = static_cast<std::uint32_t*>(parameters);
                args[0] = args[1] = 0;
            }
        }
        if (rematch_) return;
        rematch_ = RematchRequest{resultOwner_, resultMode_, GetTickCount64() + 12000};
        leaveAt_ = 0;
        cvarManager->log("Overhaul ranked: Play Again returning to menu for playlist " + std::to_string(resultMode_));
        gameWrapper->SetTimeout([this, life, match = resultServer_](GameWrapper*) {
            if (life.expired() || gameWrapper->IsInOnlineGame()) return;
            auto current = gameWrapper->GetGameEventAsServer();
            if (current && current.memory_address == match)
                cvarManager->executeCommand("unreal_command \"disconnect\"");
        }, 0.01f);
    }

    void tick() {
        const auto now = GetTickCount64();
        if (now < nextPoll_) return;
        if (rematch_ && now >= rematch_->expires) {
            cvarManager->log("Overhaul ranked: Play Again timed out before the menu was ready");
            rematch_.reset();
        }
        nextPoll_ = now + (layoutDirty_ && now - pageOpenedAt_ < 1800 ? 75 : 700);
        auto server = gameWrapper->GetGameEventAsServer();
        opponentForfeit(server);
        if (forfeitStore_ && (!server || server.GetbMatchEnded() || gameWrapper->IsInOnlineGame()))
            restoreForfeitMenu();
        if (server && server.GetbMatchEnded() && !gameWrapper->IsInOnlineGame() &&
            !gameWrapper->IsInFreeplay() && !gameWrapper->IsInReplay()) {
            if (const auto stack = gameWrapper->GetMenuStack()) {
                updateResult(server, stack.memory_address, now);
            }
        } else {
            if (rankedStore_) clearRankedPresentation();
            resultServer_ = 0;
            nextResultRead_ = 0;
            resultMode_ = 0;
            leaveAt_ = 0;
            scoreboardVisible_ = false;
        }
        if (!offline()) {
            owner_.clear();
            phase_.clear();
            resetMenu();
            ratingsStamp_.reset();
            ratings_ = {};
            restoreCompetitiveError();
            restorePopulation();
            return;
        }
        const auto stack = gameWrapper->GetMenuStack();
        if (!stack) return;
        const auto snapshot = session();
        const auto owner = snapshot.empty() ? "" : snapshot.substr(0, snapshot.find('\t'));
        if (owner != owner_) {
            restoreCompetitiveError();
            restorePopulation();
            resetMenu();
            ratingsStamp_.reset();
            ratings_ = {};
            owner_ = owner;
        }
        syncQueue(stack.memory_address);
        const auto tree = owner_.empty() ? 0 : findFromMenu(stack.memory_address, "MenuTree", "GFxData_MenuTree_TA");
        if (rematch_ && tree && rematch_->owner == owner_ && phase_.empty() &&
            sendRequest(rematch_->owner, "ranked-queue", rematch_->mode)) {
            cvarManager->log("Overhaul ranked: Play Again queued playlist " + std::to_string(rematch_->mode) + " from the menu");
            rematch_.reset();
        }
        if (!tree || !isCompetitive(tree)) {
            resetMenu();
            restoreCompetitiveError();
            restorePopulation();
            return;
        }

        if (loadRatings()) {
            layoutDirty_ = true;
            nextLayout_ = 0;
        }
        const auto page = currentPage(stack.memory_address);
        const auto live = gfxObject(page, L"playTileList");
        syncRankedSimulation(page,live,now);
        const auto source = gfxObject(live, L"dataProvider");
        const auto length = gfxInt(source, L"length").value_or(0);
        if (length < 3 || length > 32) {
            if (tiles_) resetMenu();
            return;
        }
        if (phase_.empty() && length > 3) {
            layoutDirty_ = nodesDirty_ = true;
        }
        if (tiles_ && live != tiles_) {
            layoutDirty_ = nodesDirty_ = true;
            hoveredSlot_ = lastSelectedSlot_ = -1;
            nextLayout_ = nextHover_ = 0;
        }
        if (!layoutDirty_ && phase_.empty() && now >= nextNodeCheck_) {
            nextNodeCheck_ = now + 2100;
            suppressNativeTileLabels(live);
            if (gfxBool(gfxObject(page, L"errorPlaylistLabel"), L"visible"))
                layoutDirty_ = nodesDirty_ = true;
            const auto store = objectProperty(objectProperty(tree, "Shell"), "DataStore");
            syncReward(store);
            for (const int row : nodeRows_) {
                if (numberCell(store, "MenuTreePlaylistNode", row, "BannerType") > 0 ||
                    stringCell(store, "MenuTreePlaylistNode", row, "Title").find_first_not_of(L" \u00a0")!=std::wstring::npos ||
                    stringCell(store, "MenuTreePlaylistNode", row, "SecondaryTitle").find_first_not_of(L" \u00a0")!=std::wstring::npos) {
                    layoutDirty_ = nodesDirty_ = true;
                    break;
                }
            }
            for (int i = 0; i < 3; ++i) {
                const auto clip = rankClipName(i);
                const auto view = gfxObject(rowContainer(live, i), clip.c_str());
                if (!view) {
                    layoutDirty_ = true;
                    break;
                }
                if (i == hoveredSlot_ && ratings_[2-i].tier > 0) {
                    const auto label = gfxObject(view,L"rankTextField");
                    if (!gfxBool(label,L"visible") || gfxText(label,L"text").empty()) {
                        if (const auto geometry = grid(live)) cardText(view,i,*geometry,true);
                    }
                }
            }
        }
        if (layoutDirty_) {
            if (now < nextLayout_) return;
            nextLayout_ = now + (now - pageOpenedAt_ < 1800 ? 125 : 1250);
            layoutDirty_ = !updateCompetitive(tree, page, live, source, length);
            return;
        }
        const auto slot = gfxInt(live, L"selectedIndex").value_or(-1);
        const int shown = hoveredSlot_ >= 0 ? hoveredSlot_ : slot;
        if (live && (shown != displayedSlot_ ||
            gfxInt(gfxObject(page, L"populationNumberTextField"), L"length") == 1 ||
            gfxInt(gfxObject(page, L"playlistPopulationNumberTextField"), L"length") == 1))
            showPopulation(page, shown);
    }

public:
    void onLoad() override {
        folder_ = gameWrapper->GetDataFolder() / "rlcareermode";
        life_ = std::make_shared<int>(0);
        const std::weak_ptr<int> life = life_;
        cancelKeys_[0] = gameWrapper->GetFNameIndexByString("Escape");
        cancelKeys_[1] = gameWrapper->GetFNameIndexByString("XboxTypeS_B");
        confirmKeys_[0] = gameWrapper->GetFNameIndexByString("XboxTypeS_A");
        confirmKeys_[1] = gameWrapper->GetFNameIndexByString("Enter");
        simControllerKey_ = gameWrapper->GetFNameIndexByString("XboxTypeS_Y");
        gameWrapper->HookEvent("Function ProjectX.EngineShare_X.EventPreLoadMap", [this, life](std::string) {
            if (life.expired() || phase_.empty()) return;
            const auto stack = gameWrapper->GetMenuStack();
            if (stack) applyQueueBanner(stack.memory_address, false);
            phase_.clear();
            queueTravelling_ = true;
        });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(pauseOpen,
            [this, life](ActorWrapper caller, void*, std::string) {
                if (life.expired()) return;
                enableForfeitMenu(caller.memory_address);
                auto server = gameWrapper->GetGameEventAsServer();
                if (matchArm(server, "overhaul-series-arm.tsv") && !rankedArm(server)) {
                    closeRest();
                    restMenu_=caller.memory_address;
                    pausedSeries_ = server.memory_address;
                    restPaused_=gameWrapper->IsPaused() || !!server.GetPauser();
                    simPressed_ = true;
                }
            });
        gameWrapper->HookEventPost(pauseClose, [this, life](std::string) {
            if (life.expired()) return;
            closeRest();
            restoreForfeitMenu();
        });
        gameWrapper->HookEvent(forfeitEvent, [this, life](std::string) {
            if (!life.expired()) forfeitRanked();
        });
        gameWrapper->HookEventWithCaller<ActorWrapper>(readyEvent,
            [this, life](ActorWrapper caller, void* parameters, std::string) {
                if (!life.expired()) playAgain(caller.memory_address, parameters, life);
            });
        gameWrapper->RegisterDrawable([this, life](CanvasWrapper canvas) {
            if (life.expired()) return;
            tick();
            if (resultServer_ && scoreboardVisible_ && !resultPortraits_.empty()) {
                const auto screen = canvas.GetSize();
                constexpr auto opaque = static_cast<char>(255);
                canvas.SetColor(opaque,opaque,opaque,opaque);
                for (const auto& portrait : resultPortraits_) {
                    if (!portrait.image->IsLoadedForCanvas()) continue;
                    canvas.SetPosition(Vector2F{portrait.x * screen.X,portrait.y * screen.Y});
                    canvas.DrawRect(portrait.w * screen.X,portrait.h * screen.Y,portrait.image.get());
                }
            }
            drawSimRest(canvas);
            if (tiles_) {
                handleInputs();
            }
            bool cancel = false;
            if (!phase_.empty() && !owner_.empty() && offline()) {
                for (const int key : cancelKeys_) if (key > 0 && gameWrapper->IsKeyPressed(key)) cancel = true;
                if (cancel && !cancelHeld_) sendRequest(owner_, "ranked-cancel", 0);
            }
            cancelHeld_ = cancel;
        });
        gameWrapper->HookEventWithCaller<ActorWrapper>(clickEvent,
            [this, life](ActorWrapper caller, void* parameters, std::string) {
                if (life.expired() || owner_.empty() || !offline() || !parameters ||
                    caller.memory_address != tree_ || !isCompetitive(tree_)) return;
                const auto input = read<Name>(reinterpret_cast<std::uintptr_t>(parameters));
                if (!input) return;
                const auto mode = localNodes_.find({input->index, input->number});
                const auto none = findName("None");
                if (mode == localNodes_.end() || none.index < 0 || !session().starts_with(owner_ + '\t')) return;
                // The native click still executes, with no matching child.
                // This mirrors the existing career inventory's input reroute.
                *static_cast<Name*>(parameters) = none;
                queue(mode->second);
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(pageEvent,
            [this, life](ActorWrapper, void*, std::string) {
                if (life.expired()) return;
                restorePopulation();
                resetMenu();
                pageOpenedAt_ = GetTickCount64();
                nextPoll_ = 0;
            });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(xpEvent,
            [this, life](ActorWrapper caller, void* params, std::string) {
                if (life.expired() || !params || !tree_ || owner_.empty() ||
                    !isKind(caller.memory_address, "GFxData_MenuTreeNode_Playlist_TA")) return;
                const auto data = reinterpret_cast<std::uintptr_t>(params);
                // ENGAGEMENTEVENTTYPE_DOUBLEXP is zero in the shipped menu.
                if (read<unsigned char>(data).value_or(255) != 0) return;
                const auto node = objectProperty(caller.memory_address, "ProxyObject");
                const auto offset = inheritedProperty<Name>(classOf(node), "NodeID");
                const auto id = offset ? read<Name>(node + *offset) : std::nullopt;
                if (!id || !localNodes_.contains({id->index, id->number})) return;
                if (!offline() || !isCompetitive(tree_)) return;
                auto cls = classOf(caller.memory_address);
                std::uintptr_t fn = 0;
                for (int i = 0; cls && !fn && i < 16; ++i, cls = superOf(cls))
                    fn = field(cls, "CanShowEngagementEventType");
                auto result = property(fn, "ReturnValue", 4);
                if (!result) result = property(fn, "ReturnValue", 1);
                const auto size = read<std::uint16_t>(fn + 0x146).value_or(0);
                if (result && *result > 0 && *result < size)
                    *reinterpret_cast<unsigned char*>(data + *result) = 0;
            });
    }

    void onUnload() override {
        life_.reset();
        resetMenu();
        restoreForfeitMenu();
        clearRankedPresentation();
        gameWrapper->UnhookEvent(clickEvent);
        gameWrapper->UnhookEvent(readyEvent);
        gameWrapper->UnhookEventPost(pageEvent);
        gameWrapper->UnhookEventPost(xpEvent);
        closeRest();
        gameWrapper->UnhookEventPost(pauseOpen);
        gameWrapper->UnhookEventPost(pauseClose);
        gameWrapper->UnhookEvent(forfeitEvent);
        restoreCompetitiveError();
        restorePopulation();
        owner_.clear();
        if (offline()) {
            const auto stack = gameWrapper->GetMenuStack();
            if (stack) syncQueue(stack.memory_address);
        }
    }
};

BAKKESMOD_PLUGIN(NativeCareerRanked, "Overhaul Native Career Ranked", "0.1.11", 0)
