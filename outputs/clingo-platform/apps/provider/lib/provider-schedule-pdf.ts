import { dayMinutes, type Employee } from "./provider-client";
import { scheduleOn } from "./provider-schedule";

// Draw with browser fonts so employee names retain all their Unicode characters.
export function schedulePdf(employees: Employee[], dates: string[]): Blob {
  const rows = employees.flatMap(employee => dates.map(date => {
    const shift = scheduleOn(employee, date);
    return [employee.name, date, shift.enabled ? shift.start : "Wolne", shift.enabled ? shift.end : "", String(dayMinutes(shift))];
  }));
  const perPage = 32;
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const chunks: BlobPart[] = [];
  const offsets = [0];
  let length = 0;
  function append(data: string | Uint8Array<ArrayBuffer>) {
    chunks.push(data);
    length += typeof data === "string" ? data.length : data.byteLength;
  }
  function object(id: number, content: string) {
    offsets[id] = length;
    append(`${id} 0 obj\n${content}\nendobj\n`);
  }
  append("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const ids = Array.from({ length: pages }, (_, i) => 3 + 3 * i);
  object(2, `<< /Type /Pages /Count ${pages} /Kids [${ids.map(id => id + " 0 R").join(" ")}] >>`);
  const canvas = document.createElement("canvas");
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext("2d")!;
  ids.forEach((id, i) => {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#172338";
    ctx.font = "bold 38px sans-serif";
    ctx.fillText("Grafik pracy", 60, 90);
    ctx.font = "24px sans-serif";
    ctx.fillText(dates.length > 1 ? dates[0] + " - " + dates[dates.length - 1] : dates[0], 60, 140);
    const columns = [60, 545, 765, 890, 1010, 1140];
    function line(cells: string[], y: number) {
      cells.forEach((cell, col) => ctx.fillText(cell, columns[col], y, columns[col + 1] - columns[col] - 14));
    }
    line(["Pracownik", "Data", "Od", "Do", "Minuty"], 216);
    rows.slice(i * perPage, (i + 1) * perPage).forEach((row, j) => line(row, 270 + j * 40));
    ctx.fillText(`${i + 1} / ${pages}`, 60, 1615);
    const bytes = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", .92).split(",")[1]), char => char.charCodeAt(0));
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    const paint = "q 595 0 0 842 0 0 cm /Sheet Do Q\n";
    object(id + 1, `<< /Length ${paint.length} >>\nstream\n${paint}endstream`);
    offsets[id + 2] = length;
    append(`${id + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);
    append(bytes);
    append("\nendstream\nendobj\n");
  });
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}
