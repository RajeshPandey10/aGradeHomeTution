import { FB_WHATSAPP, gradeParts, salaryText, shortLocation, subjectsText } from "@/lib/fbPost";
import { labelFor } from "@/lib/enums";
import type { ParentProfile } from "@/services/parentService";

/**
 * Draws the "Home Tutors Required" picture for Facebook: every vacancy in one
 * PNG, drawn in the browser. Ten or more vacancies go in two columns so the
 * picture stays a shape Facebook shows well.
 */
const NAVY = "#14294b";
const ORANGE = "#f7941d";
const INK = "#33415c";
const LINE = "#dfe5ee";
const PAD = 56;
const COLUMN = 1080;
const TWO_COLUMNS_FROM = 10;

const WHATSAPP_PATH =
  "M17.5 14.4c-.3-.2-1.8-.9-2-1-.3-.1-.5-.1-.7.2-.2.3-.8 1-.9 1.1-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5C10 8.900 9.400 7.400 9.200 6.800c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4C6.800 7 6 7.700 6 9.200s1.100 2.900 1.200 3.100c.1.2 2.100 3.200 5.100 4.500.7.3 1.300.5 1.700.6.7.2 1.400.2 1.900.1.6-.1 1.800-.7 2-1.400.2-.7.2-1.300.2-1.400-.1-.2-.3-.2-.6-.3z";
const APPLE_PATH =
  "M18.710 19.500c-.83 1.240-1.710 2.450-3.050 2.470-1.340.03-1.770-.79-3.290-.79-1.530 0-2 .77-3.270.82-1.310.05-2.300-1.320-3.140-2.530C4.250 17 2.940 12.450 4.700 9.390c.87-1.520 2.430-2.480 4.120-2.510 1.280-.02 2.500.87 3.290.87.78 0 2.260-1.070 3.810-.91.65.03 2.470.26 3.640 1.980-.09.06-2.170 1.280-2.150 3.810.03 3.020 2.650 4.030 2.680 4.040-.03.07-.42 1.440-1.380 2.830M13 3.500c.73-.83 1.940-1.460 2.940-1.500.13 1.170-.34 2.350-1.040 3.190-.69.85-1.830 1.510-2.950 1.420-.15-1.150.41-2.350 1.050-3.110z";

type Weight = "500" | "600" | "700";
const FONT = "AGrade Poster";
const font = (weight: Weight, size: number) => `${weight} ${size}px "${FONT}", Arial, sans-serif`;

let assets: Promise<HTMLImageElement> | null = null;
function loadAssets() {
  assets ??= (async () => {
    const faces = (
      [["500", "Medium"], ["600", "SemiBold"], ["700", "Bold"]] as const
    ).map(([weight, file]) => new FontFace(FONT, `url(/facebook/Poppins-${file}.ttf)`, { weight }));
    (await Promise.all(faces.map((f) => f.load()))).forEach((f) => document.fonts.add(f));
    const logo = new Image();
    logo.src = "/facebook/logo.png";
    await logo.decode();
    return logo;
  })();
  assets.catch(() => (assets = null));
  return assets;
}

/** "Nursery (NEB) ×2, 7 (NEB)" */
function gradesLine(r: ParentProfile) {
  const counts = new Map<string, number>();
  for (const g of gradeParts(r)) counts.set(g, (counts.get(g) || 0) + 1);
  return [...counts].map(([g, n]) => `${/^\d/.test(g) ? `Grade ${g}` : g}${n > 1 ? ` ×${n}` : ""}`).join(", ");
}

/** "8:00 AM", "9:30 AM" → "8:00–9:30 AM" */
function slotText({ start, end }: { start: string; end: string }) {
  const half = (v: string) => v.trim().match(/\s*(am|pm)$/i)?.[1].toUpperCase();
  const from = half(start) && half(start) === half(end) ? start.trim().replace(/\s*(am|pm)$/i, "") : start.trim();
  return `${from}–${end.trim()}`;
}

/** "Rs. 12,000" and "per month", or the salary as written. */
function priceOf(r: ParentProfile): [string, string] {
  const plain = String(r.salary || "").trim().replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(plain) ? [`Rs. ${Number(plain).toLocaleString("en-IN")}`, "per month"] : [salaryText(r.salary), ""];
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(next).width <= width) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines) kept[maxLines - 1] += "…";
  return kept.map((l) => {
    let cut = l;
    while (cut.length > 2 && ctx.measureText(cut).width > width) cut = `${cut.replace(/…$/, "").slice(0, -1)}…`;
    return cut;
  });
}

interface Row {
  place: string[];
  details: string[];
  time: string[];
  price: string[];
  per: string;
  height: number;
}

const PRICE_WIDTH = 250;
function measure(ctx: CanvasRenderingContext2D, r: ParentProfile): Row {
  const width = COLUMN - PAD * 2 - PRICE_WIDTH - 24;
  ctx.font = font("700", 35);
  const place = wrap(ctx, shortLocation(r.location), width, 2);
  ctx.font = font("500", 27);
  const gender = r.teacherGender ? labelFor("teacherGender", r.teacherGender) : "";
  const details = wrap(ctx, [gradesLine(r), subjectsText(r), gender].filter((t) => t && t !== "—").join(" · "), width, 3);
  const time = wrap(ctx, (r.timeSlots || []).map(slotText).join(" or "), width, 2).filter(Boolean);
  const [amount, per] = priceOf(r);
  ctx.font = font("700", 37);
  const price = wrap(ctx, amount, PRICE_WIDTH, 3);
  const left = place.length * 46 + details.length * 38 + time.length * 38;
  return { place, details, time, price, per, height: Math.max(left, price.length * 44 + (per ? 32 : 0)) + 48 };
}

function drawRow(ctx: CanvasRenderingContext2D, row: Row, x: number, y: number) {
  let line = y + 24;
  const put = (lines: string[], weight: Weight, size: number, color: string, step: number) => {
    ctx.font = font(weight, size);
    ctx.fillStyle = color;
    for (const text of lines) {
      ctx.fillText(text, x + PAD, line + size);
      line += step;
    }
  };
  put(row.place, "700", 35, NAVY, 46);
  put(row.details, "500", 27, INK, 38);
  put(row.time, "500", 27, INK, 38);

  ctx.textAlign = "right";
  const right = x + COLUMN - PAD;
  const blockHeight = row.price.length * 44 + (row.per ? 32 : 0);
  let top = y + (row.height - blockHeight) / 2;
  ctx.font = font("700", 37);
  ctx.fillStyle = NAVY;
  for (const text of row.price) {
    ctx.fillText(text, right, top + 36);
    top += 44;
  }
  if (row.per) {
    ctx.font = font("500", 24);
    ctx.fillStyle = INK;
    ctx.fillText(row.per, right, top + 22);
  }
  ctx.textAlign = "left";
}

function icon(ctx: CanvasRenderingContext2D, path: string, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(path));
  ctx.restore();
}

function playIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const shape = (color: string, points: [number, number][]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + px * size, y + py * size));
    ctx.fill();
  };
  shape("#00c3ff", [[0.08, 0], [0.56, 0.5], [0.08, 1]]);
  shape("#00e676", [[0.08, 0], [0.73, 0.34], [0.56, 0.5]]);
  shape("#ff3d47", [[0.08, 1], [0.56, 0.5], [0.73, 0.66]]);
  shape("#ffce00", [[0.73, 0.34], [1, 0.5], [0.73, 0.66], [0.56, 0.5]]);
}

function badge(ctx: CanvasRenderingContext2D, x: number, y: number, store: "play" | "apple") {
  const [w, h] = [250, 76];
  ctx.fillStyle = "#0b0f19";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  if (store === "play") playIcon(ctx, x + 20, y + 19, 38);
  else icon(ctx, APPLE_PATH, x + 14, y + 14, 46, "#ffffff");
  ctx.fillStyle = "#ffffff";
  ctx.font = font("600", 26);
  ctx.fillText(store === "play" ? "Google Play" : "App Store", x + 72, y + 47);
}

/** The picture as a PNG. */
export async function drawVacancies(requests: ParentProfile[]): Promise<Blob> {
  const logo = await loadAssets();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the picture");

  const rows = requests.map((r) => measure(ctx, r));
  const columns: Row[][] = [[]];
  if (rows.length >= TWO_COLUMNS_FROM) {
    const half = rows.reduce((sum, r) => sum + r.height, 0) / 2;
    let used = 0;
    columns.push([]);
    for (const row of rows) {
      columns[used + row.height / 2 <= half ? 0 : 1].push(row);
      used += row.height;
    }
  } else columns[0] = rows;

  const width = COLUMN * columns.length;
  const HEADER = 214;
  const FOOTER = 286;
  const body = Math.max(...columns.map((c) => c.reduce((sum, r) => sum + r.height, 0)));
  const height = 14 + HEADER + body + 20 + FOOTER;
  canvas.width = width;
  canvas.height = height;
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, width, 60);

  // Header: navy, rounded at the bottom, with the logo in a white circle
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.roundRect(0, 14, width, HEADER - 24, [0, 0, 40, 40]);
  ctx.fill();
  const middle = 14 + (HEADER - 24) / 2;
  ctx.font = font("700", 62);
  const title = "Home Tutors Required";
  const groupWidth = 140 + 32 + ctx.measureText(title).width;
  const startX = (width - groupWidth) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(startX + 70, middle, 70, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();
  ctx.drawImage(logo, startX + 8, middle - 62, 124, 124);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, startX + 172, middle + 22);

  columns.forEach((column, c) => {
    let y = 14 + HEADER - 10;
    column.forEach((row, i) => {
      if (i) {
        ctx.fillStyle = LINE;
        ctx.fillRect(c * COLUMN + PAD, y, COLUMN - PAD * 2, 2);
      }
      drawRow(ctx, row, c * COLUMN, y);
      y += row.height;
    });
  });
  if (columns.length > 1) {
    ctx.fillStyle = LINE;
    ctx.fillRect(COLUMN - 1, 14 + HEADER + 10, 2, body - 20);
  }

  // Footer
  const top = height - FOOTER;
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, top, width, FOOTER);
  ctx.fillStyle = NAVY;
  ctx.textAlign = "center";
  ctx.font = font("600", 32);
  ctx.fillText("Experienced and dedicated teachers, contact us", width / 2, top + 58);
  ctx.textAlign = "left";

  ctx.font = font("700", 48);
  const phone = `WhatsApp ${FB_WHATSAPP}`;
  const phoneX = (width - (76 + ctx.measureText(phone).width)) / 2;
  ctx.fillStyle = "#1faf54";
  ctx.beginPath();
  ctx.arc(phoneX + 30, top + 112, 30, 0, Math.PI * 2);
  ctx.fill();
  icon(ctx, WHATSAPP_PATH, phoneX + 6, top + 88, 48, "#ffffff");
  ctx.fillStyle = NAVY;
  ctx.fillText(phone, phoneX + 76, top + 130);

  ctx.fillStyle = "rgba(20,41,75,.3)";
  ctx.fillRect(width / 2 - 440, top + 166, 880, 2);
  ctx.fillStyle = NAVY;
  ctx.font = font("600", 28);
  const label = "Available on";
  const labelWidth = ctx.measureText(label).width;
  const badgesX = (width - (labelWidth + 24 + 250 + 20 + 250)) / 2;
  ctx.fillText(label, badgesX, top + 236);
  badge(ctx, badgesX + labelWidth + 24, top + 188, "play");
  badge(ctx, badgesX + labelWidth + 24 + 270, top + 188, "apple");

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture is too large. Exclude some tuitions."))), "image/png"),
  );
}
