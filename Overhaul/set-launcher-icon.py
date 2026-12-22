"""Set the Windows launcher icon while preserving the embedded Node application."""
import ctypes as c
from ctypes import wintypes as w
from pathlib import Path
import struct
import sys


def version_resource(version):
    major, minor, patch = map(int, version.split("."))
    def wide(text):
        return (text + "\0").encode("utf-16le")

    def block(key, value=b"", children=(), binary=False):
        data = bytearray(struct.pack("<HHH", 0, len(value) if binary else len(value)//2, int(not binary)))
        data.extend(wide(key))
        for item in (value, *children):
            data.extend(bytes(-len(data) % 4))
            data.extend(item)
        struct.pack_into("<H", data, 0, len(data))
        return bytes(data)

    product = "RLCareer Overhaul"
    fields = dict(CompanyName="Ettyg99", FileDescription=product, FileVersion=version,
                  InternalName="RLCareer-Overhaul", OriginalFilename="RLCareer-Overhaul.exe",
                  ProductName=product, ProductVersion=version, LegalCopyright="Copyright Ettyg99")
    strings = block("040904B0", children=[block(k,wide(v)) for k,v in fields.items()])
    translation = block("Translation", struct.pack("<HH",1033,1200), binary=True)
    numbers = (major << 16 | minor, patch << 16)
    fixed = struct.pack("<13I",0xFEEF04BD,0x10000,*numbers,*numbers,0x3f,0,0x40004,1,0,0,0)
    return block("VS_VERSION_INFO",fixed,[block("StringFileInfo",children=[strings]),
                 block("VarFileInfo",children=[translation])],binary=True)


def install(executable, icon, version):
    api = c.WinDLL("kernel32", use_last_error=True)
    api.BeginUpdateResourceW.argtypes = (w.LPCWSTR, w.BOOL)
    api.BeginUpdateResourceW.restype = w.HANDLE
    api.UpdateResourceW.argtypes = (w.HANDLE, c.c_void_p, c.c_void_p, w.WORD, c.c_void_p, w.DWORD)
    api.UpdateResourceW.restype = w.BOOL
    api.EndUpdateResourceW.argtypes = (w.HANDLE, w.BOOL)
    api.EndUpdateResourceW.restype = w.BOOL
    api.LoadLibraryExW.argtypes = (w.LPCWSTR, w.HANDLE, w.DWORD)
    api.LoadLibraryExW.restype = w.HANDLE
    api.FreeLibrary.argtypes = (w.HANDLE,)
    callback_type = c.WINFUNCTYPE(w.BOOL, w.HANDLE, c.c_void_p, c.c_void_p, w.LPARAM)
    api.EnumResourceNamesW.argtypes = (w.HANDLE, c.c_void_p, callback_type, w.LPARAM)

    data = icon.read_bytes()
    reserved, kind, count = struct.unpack_from("<HHH", data)
    if (reserved, kind, count) != (0, 1, 1):
        raise ValueError("Expected one launcher icon")
    width, height, colors, _, planes, depth, length, offset = struct.unpack_from("<BBBBHHII", data, 6)
    bitmap = data[offset:offset + length]
    if not length or len(bitmap) != length:
        raise ValueError("Invalid launcher icon data")

    group_names = []

    @callback_type
    def collect(_module, _kind, name, _param):
        if name and name <= 65535:
            group_names.append(name)
        return True

    module = api.LoadLibraryExW(str(executable), None, 2)
    if not module:
        raise c.WinError(c.get_last_error())
    try:
        api.EnumResourceNamesW(module, 14, collect, 0)
    finally:
        api.FreeLibrary(module)

    handle = api.BeginUpdateResourceW(str(executable), False)
    if not handle:
        raise c.WinError(c.get_last_error())
    image_id = 8190
    group = struct.pack("<HHHBBBBHHIH", 0, 1, 1, width, height, colors, 0, planes, depth, length, image_id)
    completed = False
    try:
        if not api.UpdateResourceW(handle, 3, image_id, 1033, bitmap, len(bitmap)):
            raise c.WinError(c.get_last_error())
        for group_id in group_names or [1]:
            if not api.UpdateResourceW(handle, 14, group_id, 1033, group, len(group)):
                raise c.WinError(c.get_last_error())
        metadata = version_resource(version)
        if not api.UpdateResourceW(handle, 16, 1, 1033, metadata, len(metadata)):
            raise c.WinError(c.get_last_error())
        completed = True
    finally:
        if not api.EndUpdateResourceW(handle, not completed):
            raise c.WinError(c.get_last_error())


if __name__ == "__main__":
    install(Path(sys.argv[1]).resolve(), Path(sys.argv[2]), sys.argv[3])
