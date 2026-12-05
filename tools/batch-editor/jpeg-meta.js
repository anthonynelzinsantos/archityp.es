'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');

const ARTIST = 'Anthony Nelzin-Santos';
const COPYRIGHT = 'Anthony Nelzin-Santos, CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr)';

const TAG_ARTIST = 0x013b;
const TAG_COPYRIGHT = 0x8298;
const TAG_GPS_IFD = 0x8825;

const EXIF_HEADER = Buffer.from('Exif\0\0', 'latin1');
const XMP_HEADER = Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1');
const PHOTOSHOP_HEADER = Buffer.from('Photoshop 3.0\0', 'latin1');

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

const IPTC_PLACE_DATASETS = new Set([26, 27, 90, 92, 95, 100, 101]);
const IPTC_BYLINE = 80;
const IPTC_COPYRIGHT = 116;
const XMP_PLACE_NAMES = [
  'photoshop:City',
  'photoshop:State',
  'photoshop:Country',
  'Iptc4xmpCore:Location',
  'Iptc4xmpCore:CountryCode',
  'Iptc4xmpExt:LocationShown',
  'Iptc4xmpExt:LocationCreated',
];

function splitJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('Ce fichier n’est pas un JPEG.');
  const segments = [];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new Error('Segment JPEG illisible.');
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xda) return { segments, tail: buf.subarray(i) };
    if (marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) throw new Error('Segment JPEG inattendu.');
    const length = buf.readUInt16BE(i + 2);
    if (length < 2 || i + 2 + length > buf.length) throw new Error('Segment JPEG tronqué.');
    segments.push({ marker, data: buf.subarray(i + 4, i + 2 + length) });
    i += 2 + length;
  }
  throw new Error('JPEG sans données d’image.');
}

function joinJpeg(segments, tail) {
  const parts = [Buffer.from([0xff, 0xd8])];
  for (const { marker, data } of segments) {
    if (data.length + 2 > 0xffff) throw new Error('Segment de métadonnées trop gros.');
    const head = Buffer.alloc(4);
    head[0] = 0xff;
    head[1] = marker;
    head.writeUInt16BE(data.length + 2, 2);
    parts.push(head, data);
  }
  parts.push(tail);
  return Buffer.concat(parts);
}

function startsWith(buf, prefix) {
  return buf.length >= prefix.length && buf.subarray(0, prefix.length).equals(prefix);
}

function asciiValue(text) {
  return Buffer.from(text + '\0', 'latin1');
}

function tiffReader(t) {
  const order = t.toString('latin1', 0, 2);
  if (order !== 'MM' && order !== 'II') throw new Error('EXIF illisible.');
  const be = order === 'MM';
  if ((be ? t.readUInt16BE(2) : t.readUInt16LE(2)) !== 42) throw new Error('EXIF illisible.');
  return {
    be,
    u16: (o) => (be ? t.readUInt16BE(o) : t.readUInt16LE(o)),
    u32: (o) => (be ? t.readUInt32BE(o) : t.readUInt32LE(o)),
  };
}

function readEntries(t, r, ifdOffset) {
  if (ifdOffset < 8 || ifdOffset + 2 > t.length) throw new Error('EXIF illisible.');
  const count = r.u16(ifdOffset);
  if (ifdOffset + 2 + count * 12 + 4 > t.length) throw new Error('EXIF illisible.');
  const entries = [];
  for (let k = 0; k < count; k++) {
    const o = ifdOffset + 2 + k * 12;
    const type = r.u16(o + 2);
    const n = r.u32(o + 4);
    const size = (TYPE_SIZE[type] || 1) * n;
    const field = Buffer.from(t.subarray(o + 8, o + 12));
    const external = size > 4 ? { offset: r.u32(o + 8), size } : null;
    if (external && external.offset + external.size > t.length) throw new Error('EXIF illisible.');
    entries.push({ tag: r.u16(o), type, count: n, field, external });
  }
  return { entries, next: r.u32(ifdOffset + 2 + count * 12), tableSize: 2 + count * 12 + 4 };
}

function entryValue(t, entry) {
  return entry.external ? t.subarray(entry.external.offset, entry.external.offset + entry.external.size) : entry.field.subarray(0, entry.count);
}

function zero(t, offset, size) {
  t.fill(0, offset, offset + size);
}

function eraseGpsIfd(t, r, offset) {
  const { entries, tableSize } = readEntries(t, r, offset);
  for (const e of entries) if (e.external) zero(t, e.external.offset, e.external.size);
  zero(t, offset, tableSize);
}

function newEntry(tag, text) {
  const value = asciiValue(text);
  return { tag, type: 2, count: value.length, field: Buffer.alloc(4), external: null, fresh: value };
}

function rewriteTiff(t, changes) {
  const r = tiffReader(t);
  const ifd0 = r.u32(4);
  const { entries, next, tableSize } = readEntries(t, r, ifd0);
  let dirty = false;

  const gps = entries.find((e) => e.tag === TAG_GPS_IFD);
  if (gps) {
    eraseGpsIfd(t, r, r.be ? gps.field.readUInt32BE(0) : gps.field.readUInt32LE(0));
    entries.splice(entries.indexOf(gps), 1);
    changes.gps = true;
    dirty = true;
  }

  for (const [tag, text] of [[TAG_ARTIST, ARTIST], [TAG_COPYRIGHT, COPYRIGHT]]) {
    const wanted = asciiValue(text);
    const at = entries.findIndex((e) => e.tag === tag);
    if (at >= 0) {
      if (entries[at].type === 2 && entryValue(t, entries[at]).equals(wanted)) continue;
      if (entries[at].external) zero(t, entries[at].external.offset, entries[at].external.size);
      entries.splice(at, 1);
    }
    entries.push(newEntry(tag, text));
    changes.rights = true;
    dirty = true;
  }

  if (!dirty) return null;

  entries.sort((a, b) => a.tag - b.tag);
  const evenEnd = t.length + (t.length % 2);
  const tableOffset = evenEnd;
  const table = Buffer.alloc(2 + entries.length * 12 + 4);
  let extra = tableOffset + table.length;
  const extras = [];

  const put16 = (v, o) => (r.be ? table.writeUInt16BE(v, o) : table.writeUInt16LE(v, o));
  const put32 = (v, o) => (r.be ? table.writeUInt32BE(v, o) : table.writeUInt32LE(v, o));

  put16(entries.length, 0);
  entries.forEach((e, k) => {
    const o = 2 + k * 12;
    put16(e.tag, o);
    put16(e.type, o + 2);
    put32(e.count, o + 4);
    if (e.fresh) {
      put32(extra, o + 8);
      extras.push(e.fresh);
      extra += e.fresh.length + (e.fresh.length % 2);
      if (e.fresh.length % 2) extras.push(Buffer.alloc(1));
    } else {
      e.field.copy(table, o + 8);
    }
  });
  put32(next, 2 + entries.length * 12);

  zero(t, ifd0, tableSize);
  const out = Buffer.concat([t, Buffer.alloc(evenEnd - t.length), table, ...extras]);
  if (r.be) out.writeUInt32BE(tableOffset, 4);
  else out.writeUInt32LE(tableOffset, 4);
  return out;
}

function freshTiff() {
  const artist = asciiValue(ARTIST);
  const copyright = asciiValue(COPYRIGHT);
  const tableSize = 2 + 2 * 12 + 4;
  const artistOffset = 8 + tableSize;
  const copyrightOffset = artistOffset + artist.length + (artist.length % 2);
  const out = Buffer.alloc(copyrightOffset + copyright.length + (copyright.length % 2));
  out.write('MM', 0, 'latin1');
  out.writeUInt16BE(42, 2);
  out.writeUInt32BE(8, 4);
  out.writeUInt16BE(2, 8);
  [[TAG_ARTIST, artist, artistOffset], [TAG_COPYRIGHT, copyright, copyrightOffset]].forEach(([tag, value, offset], k) => {
    const o = 10 + k * 12;
    out.writeUInt16BE(tag, o);
    out.writeUInt16BE(2, o + 2);
    out.writeUInt32BE(value.length, o + 4);
    out.writeUInt32BE(offset, o + 8);
    value.copy(out, offset);
  });
  return out;
}

function cleanExif(segment, changes) {
  const t = Buffer.from(segment.data.subarray(EXIF_HEADER.length));
  const out = rewriteTiff(t, changes);
  if (!out) return segment;
  return { marker: segment.marker, data: Buffer.concat([EXIF_HEADER, out]) };
}

function xmlEscape(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const XMP_RIGHTS = `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${xmlEscape(COPYRIGHT)}</rdf:li></rdf:Alt></dc:rights>`;
const XMP_CREATOR = `<dc:creator><rdf:Seq><rdf:li>${xmlEscape(ARTIST)}</rdf:li></rdf:Seq></dc:creator>`;

function declareDc(packet) {
  if (/xmlns:dc=/.test(packet)) return packet;
  return packet.replace('<rdf:Description', () => '<rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"');
}

function setXmpElement(packet, name, element, after) {
  const existing = new RegExp(`<${name}>[\\s\\S]*?</${name}>`);
  if (existing.test(packet)) return packet.replace(existing, () => element);
  if (after && packet.includes(after)) return packet.replace(after, () => after + element);
  const close = packet.lastIndexOf('</rdf:Description>');
  if (close >= 0) return packet.slice(0, close) + element + packet.slice(close);
  const selfClosed = packet.match(/<rdf:Description\b[^>]*\/>/);
  if (!selfClosed) throw new Error('XMP illisible.');
  return packet.replace(selfClosed[0], () => `${selfClosed[0].slice(0, -2)}>${element}</rdf:Description>`);
}

function cleanXmp(segment, changes) {
  const packet = segment.data.toString('latin1', XMP_HEADER.length);
  let next = packet;
  for (const name of XMP_PLACE_NAMES) {
    next = next.replace(new RegExp(`\\s+${name}="[^"]*"`, 'g'), '');
    next = next.replace(new RegExp(`<${name}(\\s[^>]*)?/>`, 'g'), '');
    next = next.replace(new RegExp(`<${name}(\\s[^>]*)?>[\\s\\S]*?</${name}>`, 'g'), '');
  }
  next = next.replace(/\s+exif:GPS\w+="[^"]*"/g, '').replace(/<exif:GPS\w+(\s[^>]*)?>[\s\S]*?<\/exif:GPS\w+>/g, '');
  const placeRemoved = next !== packet;

  const withRights = setXmpElement(declareDc(next), 'dc:rights', XMP_RIGHTS);
  const withCreator = setXmpElement(withRights, 'dc:creator', XMP_CREATOR, '</dc:rights>');
  const rightsChanged = withCreator !== next;

  if (!placeRemoved && !rightsChanged) return segment;
  if (placeRemoved) changes.place = true;
  if (rightsChanged) changes.rights = true;
  return { marker: segment.marker, data: Buffer.concat([XMP_HEADER, Buffer.from(withCreator, 'latin1')]) };
}

function rewriteIptcRecords(data) {
  const records = [];
  let q = 0;
  while (q + 5 <= data.length && data[q] === 0x1c) {
    const length = data.readUInt16BE(q + 3);
    if (length & 0x8000 || q + 5 + length > data.length) throw new Error('IPTC illisible.');
    records.push({ record: data[q + 1], dataset: data[q + 2], raw: data.subarray(q, q + 5 + length) });
    q += 5 + length;
  }
  const rest = data.subarray(q);
  const kept = records.filter((r) => !(r.record === 2 && IPTC_PLACE_DATASETS.has(r.dataset)));
  const place = kept.length !== records.length;
  let rights = false;

  for (const [dataset, text] of [[IPTC_BYLINE, ARTIST], [IPTC_COPYRIGHT, COPYRIGHT]]) {
    const value = Buffer.from(text, 'latin1');
    const raw = Buffer.concat([Buffer.from([0x1c, 2, dataset, value.length >> 8, value.length & 0xff]), value]);
    const at = kept.findIndex((r) => r.record === 2 && r.dataset === dataset);
    if (at >= 0) {
      if (!kept[at].raw.equals(raw)) rights = true;
      kept[at] = { record: 2, dataset, raw };
    } else {
      const before = kept.findIndex((r) => r.record > 2 || (r.record === 2 && r.dataset > dataset));
      kept.splice(before < 0 ? kept.length : before, 0, { record: 2, dataset, raw });
      rights = true;
    }
  }

  if (!place && !rights) return null;
  return { data: Buffer.concat([...kept.map((r) => r.raw), rest]), place, rights };
}

function cleanIptc(segment, changes) {
  const body = segment.data;
  const parts = [PHOTOSHOP_HEADER];
  const resources = [];
  let p = PHOTOSHOP_HEADER.length;
  while (p + 12 <= body.length && body.toString('latin1', p, p + 4) === '8BIM') {
    const id = body.readUInt16BE(p + 4);
    const nameLength = body[p + 6];
    const nameEnd = p + 7 + nameLength + ((1 + nameLength) % 2);
    const size = body.readUInt32BE(nameEnd);
    const dataStart = nameEnd + 4;
    const dataEnd = dataStart + size;
    if (dataEnd > body.length) throw new Error('IPTC illisible.');
    const padded = dataEnd + (size % 2);
    resources.push({ id, head: body.subarray(p, nameEnd), data: body.subarray(dataStart, dataEnd) });
    p = padded;
  }
  const iptc = resources.find((x) => x.id === 0x0404);
  if (!iptc) return segment;
  const result = rewriteIptcRecords(iptc.data);
  if (!result) return segment;
  if (result.place) changes.place = true;
  if (result.rights) changes.rights = true;
  iptc.data = result.data;
  const digest = resources.find((x) => x.id === 0x0425 && x.data.length === 16);
  if (digest) digest.data = crypto.createHash('md5').update(result.data).digest();
  for (const x of resources) {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(x.data.length, 0);
    parts.push(x.head, size, x.data, Buffer.alloc(x.data.length % 2));
  }
  parts.push(body.subarray(p));
  return { marker: segment.marker, data: Buffer.concat(parts) };
}

function cleanJpeg(input) {
  const { segments, tail } = splitJpeg(input);
  const changes = { gps: false, place: false, rights: false };
  let hasExif = false;

  const out = segments.map((segment) => {
    if (segment.marker === 0xe1 && startsWith(segment.data, EXIF_HEADER)) {
      hasExif = true;
      return cleanExif(segment, changes);
    }
    if (segment.marker === 0xe1 && startsWith(segment.data, XMP_HEADER)) return cleanXmp(segment, changes);
    if (segment.marker === 0xed && startsWith(segment.data, PHOTOSHOP_HEADER)) return cleanIptc(segment, changes);
    return segment;
  });

  if (!hasExif) {
    let at = 0;
    while (at < out.length && out[at].marker === 0xe0) at++;
    out.splice(at, 0, { marker: 0xe1, data: Buffer.concat([EXIF_HEADER, freshTiff()]) });
    changes.rights = true;
  }

  const changed = changes.gps || changes.place || changes.rights;
  return { buffer: changed ? joinJpeg(out, tail) : input, changes };
}

function cleanFile(file) {
  const input = fs.readFileSync(file);
  const { buffer, changes } = cleanJpeg(input);
  if (buffer !== input) {
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, buffer);
    fs.renameSync(temp, file);
  }
  return changes;
}

module.exports = { cleanFile, cleanJpeg, ARTIST, COPYRIGHT };
