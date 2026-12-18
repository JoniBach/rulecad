// A board's fab zip, as a link carries it (@rulecad/model-link): read for its file names, never unpacked.

// The extensions a board's fab zip holds: Gerbers (.gbr, and the Protel names: .gtl top copper, .g1 an inner layer,
// .gko the outline, .gm1 a mechanical layer, …), drill files (.drl, .xln), the parts list and placement (.csv, .pos)
// and notes (.txt). KiCad's .gbrjob is a Gerber job file. Nothing that runs, nothing a browser shows as a page.
const FAB_FILE = /\.(gbr|gbrjob|g[tb][lops]|gko|gm\d*|gml|g\d+|drl|xln|csv|pos|txt)$/i;
// A fab file's bytes (base64) are a zip of board files only: its directory read for the names (nothing is
// unpacked), every entry a file with a fab extension (or a folder), no name climbing out of the zip or holding a
// control character or a colon, and a zip from its first byte (a program with a zip stuck on its end is still a
// program). The entries the directory lists must fill the zip from its first byte to the directory, end to end, so no
// file hides between them: an unzipper that reads the entries one after another, not the directory, finds the same
// files. Unzippers differ in what else they read, so each of those is held to one answer too:
// - each entry's own header says what its directory record says (name, sizes, packing), so a reader of the headers
//   ends each entry where the directory does; and no entry has its sizes after its bytes (flag 8), which only
//   unpacking could check;
// - no comments on the zip or its entries, and no zip64 records: free bytes there could hold a second directory that
//   some unzippers read instead of the first;
// - no extra field naming the file again (Info-ZIP's Unicode name, 0x7075, which some unzippers use in place of the
//   name read here), and no entry that is a link to another file (Unix file type in its attributes: files and folders
//   only).
// rulecad's own zip() writes none of these.
export function fabZipOk(b64) {
  let z;
  try {
    z = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    return false;
  }
  const dv = new DataView(z.buffer),
    u32 = (o) => dv.getUint32(o, true),
    u16 = (o) => dv.getUint16(o, true);
  if (z.length < 22 + 30 || u32(0) !== 0x04034b50) return false;
  const end = z.length - 22; // the end record, with no comment after it
  if (u32(end) !== 0x06054b50 || u16(end + 20) !== 0 || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10))
    return false;
  if (u32(end - 20) === 0x07064b50) return false; // a zip64 locator
  const count = u16(end + 10),
    names = new TextDecoder('utf-8', { fatal: true }),
    dir = u32(end + 16),
    spans = [];
  let at = dir;
  if (!count || dir + u32(end + 12) !== end) return false;
  const same = (a, b, n) => {
    for (let k = 0; k < n; k++) if (z[a + k] !== z[b + k]) return false;
    return true;
  };
  // an extra field's records, [id, size, data…]: well formed, and none of the kinds above
  const extraOk = (o, n) => {
    for (let e = o; e < o + n; e += 4 + u16(e + 2))
      if (e + 4 > o + n || e + 4 + u16(e + 2) > o + n || u16(e) === 0x7075 || u16(e) === 0x0001) return false;
    return true;
  };
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(at) !== 0x02014b50) return false;
    const n = u16(at + 28),
      x = u16(at + 30),
      local = u32(at + 42),
      flags = u16(at + 8),
      method = u16(at + 10);
    if (at + 46 + n + x > end || u16(at + 32) || u16(at + 34)) return false; // (no entry comment, one disk)
    let name;
    try {
      name = names.decode(z.subarray(at + 46, at + 46 + n));
    } catch {
      return false;
    }
    // (and the same in the entry's own header: an unzipper that reads those must find the same files, the same size)
    if (local + 30 + n > dir || u32(local) !== 0x04034b50 || u16(local + 26) !== n || !same(local + 30, at + 46, n))
      return false;
    if (flags & ~0x806 || (method !== 0 && method !== 8) || u16(local + 6) !== flags || u16(local + 8) !== method)
      return false;
    if (u32(local + 14) !== u32(at + 16) || u32(local + 18) !== u32(at + 20) || u32(local + 22) !== u32(at + 24))
      return false;
    if (!extraOk(at + 46 + n, x) || !extraOk(local + 30 + n, u16(local + 28))) return false;
    const type = (u32(at + 38) >>> 16) & 0o170000; // a Unix file type: none, a file or a folder
    if (type && type !== 0o100000 && !(type === 0o040000 && name.endsWith('/'))) return false;
    if (!name || /^[/\\]|(^|[/\\])\.\.([/\\]|$)|[\x00-\x1f\x7f:]/.test(name)) return false;
    if (!name.endsWith('/') && !FAB_FILE.test(name)) return false;
    // where the entry ends: its header, name, extra field and packed bytes
    spans.push([local, local + 30 + n + u16(local + 28) + u32(at + 20)]);
    at += 46 + n + x;
  }
  if (at !== end) return false;
  spans.sort((a, b) => a[0] - b[0]);
  let next = 0;
  for (const [from, to] of spans) {
    if (from !== next) return false;
    next = to;
  }
  return next === dir;
}
