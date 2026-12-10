// Deterministic, valid, one- or two-sheet synthetic PDF for private publication contracts.
// ASCII text only: no user content, rights grants, renderer or browser dependency.
export function makePdf(text, extraPageStream) {
  if (!/^[a-zA-Z0-9 ]+$/.test(text)) throw new Error('fixture ASCII text required');
  const stream = 'BT /F1 14 Tf 50 700 Td (' + text + ') Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + 'endstream',
  ];
  if (extraPageStream !== undefined) {
    objects[1] = '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>';
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 7 0 R >>',
      '<< /Length ' + Buffer.byteLength(extraPageStream) + ' >>\nstream\n' + extraPageStream + 'endstream',
    );
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((value,i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += (i+1) + ' 0 obj\n' + value + '\nendobj\n';
  });
  const xref = Buffer.byteLength(pdf);
  pdf += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n';
  pdf += offsets.slice(1).map(offset => String(offset).padStart(10,'0') + ' 00000 n \n').join('');
  pdf += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf,'ascii');
}
