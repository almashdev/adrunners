import { concatTransformationMatrix, degrees, drawObject, PDFDocument, PDFName, popGraphicsState, pushGraphicsState, StandardFonts } from 'pdf-lib';

/** A made-up agreement: two form fields, a line to fill in, a line to sign and a date line on page 1; initials on page 2. */
export async function agreementPdfFile(o: { turn?: number } = {}): Promise<Buffer> {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), form = doc.getForm();
  const one = doc.addPage([612, 792]), two = doc.addPage([612, 792]);
  const say = (p: typeof one, t: string, y: number) => p.drawText(t, { x: 60, y, size: 11, font });
  say(one, 'Sample delivery agreement', 720);
  say(one, 'Business name', 660);
  form.createTextField('business_name').addToPage(one, { x: 180, y: 652, width: 220, height: 20 });
  say(one, 'I have my own vehicle', 620);
  form.createCheckBox('own_vehicle').addToPage(one, { x: 200, y: 616, width: 14, height: 14 });
  say(one, 'Email: ______________________________', 580);
  say(one, 'Home address: ______________________________', 540);
  say(one, 'Signature: ______________________________', 300);
  say(one, 'Date: ____________________', 260);
  say(two, 'Initials: ____________', 200);
  if (o.turn) one.setRotation(degrees(o.turn));
  return Buffer.from(await doc.save());
}

/** One page covered by a blue picture packed as JPEG 2000, as some scanners make them. */
export async function scannedPdfFile(): Promise<Buffer> {
  const doc = await PDFDocument.create(), page = doc.addPage([612, 792]);
  const ref = doc.context.register(doc.context.stream(Buffer.from(JPX, 'base64'), { Type: 'XObject', Subtype: 'Image', Width: 32, Height: 32, Filter: 'JPXDecode' }));
  page.node.setXObject(PDFName.of('Scan'), ref);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(612, 0, 0, 792, 0, 0), drawObject('Scan'), popGraphicsState());
  return Buffer.from(await doc.save());
}
const JPX = 'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAIAAAACAAAwcHAAAAAAAPY29scgEAAAAAABAAAACxanAyY/9P/1EALwAAAAAAIAAAACAAAAAAAAAAAAAAACAAAAAgAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAUEBAAB/1wAE0BASEhQSEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAAKgAB/5PfgAgH34AIB8+0CARPgICAgICAgICAgICAgICA/9k=';
