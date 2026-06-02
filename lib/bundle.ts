import zlib from "zlib";
import unzipper from "unzipper";

export const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function isZip(buf: Buffer | Uint8Array): boolean {
  if (buf.length < 4) return false;
  const view = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  return view.subarray(0, 4).equals(ZIP_MAGIC);
}

function crc32(buf: Buffer): number {
  let table: number[] | null = (crc32 as any)._table ?? null;
  if (!table) {
    table = new Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    (crc32 as any)._table = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = ((table[(c ^ buf[i]) & 0xff] as number) ^ (c >>> 8)) >>> 0;
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZip(entries: Array<{ name: string; data: Buffer | string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  const records: Array<{
    name: string;
    crc: number;
    compressedSize: number;
    uncompressedSize: number;
    localOffset: number;
  }> = [];

  for (const entry of entries) {
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const nameBuf = Buffer.from(entry.name, "utf8");
    const compressed = zlib.deflateRawSync(data);
    const crc = crc32(data);

    // Local file header
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(8, 8); // method=deflate
    local.writeUInt16LE(0, 10); // mtime
    local.writeUInt16LE(0, 12); // mdate
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra
    localParts.push(local, nameBuf, compressed);

    records.push({
      name: entry.name,
      crc,
      compressedSize: compressed.length,
      uncompressedSize: data.length,
      localOffset: offset,
    });

    offset += local.length + nameBuf.length + compressed.length;
  }

  const localBuf = Buffer.concat(localParts);
  const centralStart = localBuf.length;

  for (const r of records) {
    const nameBuf = Buffer.from(r.name, "utf8");
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0, 8); // flags
    central.writeUInt16LE(8, 10); // method
    central.writeUInt16LE(0, 12); // mtime
    central.writeUInt16LE(0, 14); // mdate
    central.writeUInt32LE(r.crc, 16);
    central.writeUInt32LE(r.compressedSize, 20);
    central.writeUInt32LE(r.uncompressedSize, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra len
    central.writeUInt16LE(0, 32); // comment len
    central.writeUInt16LE(0, 34); // disk
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(r.localOffset, 42);
    centralParts.push(central, nameBuf);
  }

  const centralBuf = Buffer.concat(centralParts);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // disk with central directory start
  eocd.writeUInt16LE(records.length, 8);
  eocd.writeUInt16LE(records.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(centralStart, 16);
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([localBuf, centralBuf, eocd]);
}

export async function listZipEntries(buf: Buffer): Promise<string[]> {
  const directory = await unzipper.Open.buffer(buf);
  return directory.files.map((f: { path: string }) => f.path);
}

export async function hasSkillMdAtRoot(buf: Buffer): Promise<boolean> {
  if (!isZip(buf)) return false;
  try {
    const names = await listZipEntries(buf);
    return names.includes("SKILL.md");
  } catch {
    return false;
  }
}

export function wrapPlaintextAsZip(content: string): Buffer {
  return buildZip([{ name: "SKILL.md", data: content }]);
}

export async function readSkillMdFromZip(buf: Buffer): Promise<string | null> {
  try {
    const directory = await unzipper.Open.buffer(buf);
    const file = directory.files.find((f: { path: string }) => f.path === "SKILL.md");
    if (!file) return null;
    const content = await file.buffer();
    return content.toString("utf8");
  } catch {
    return null;
  }
}
