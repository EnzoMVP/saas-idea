// Complementa os tipos do @types/pdfkit com a API de imagem reaproveitável (existe no PDFKit
// 0.20, mas não está tipada): `openImage` devolve um objeto que pode ser passado a `image()`
// várias vezes sem embutir os bytes de novo.

export interface OpenedImage {
  width: number;
  height: number;
}

declare global {
  namespace PDFKit {
    interface PDFDocument {
      openImage(src: Buffer | ArrayBuffer): OpenedImage;
      image(
        src: OpenedImage,
        x?: number,
        y?: number,
        options?: Mixins.ImageOption,
      ): this;
    }
  }
}
