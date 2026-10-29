// Convenção de chaves: tudo de uma loja fica sob `stores/{storeId}/` (isolamento e limpeza por prefixo).

const store = (storeId: string) => `stores/${storeId}`;

export const keys = {
  storePrefix: store,
  avatar: (storeId: string, ext: string) =>
    `${store(storeId)}/profile/avatar.${ext}`,
  banner: (storeId: string, ext: string) =>
    `${store(storeId)}/profile/banner.${ext}`,

  artOriginal: (storeId: string, artId: string, ext: string) =>
    `${store(storeId)}/arts/${artId}/original.${ext}`,
  artWeb: (storeId: string, artId: string) =>
    `${store(storeId)}/arts/${artId}/web.webp`,
  artThumb: (storeId: string, artId: string) =>
    `${store(storeId)}/arts/${artId}/thumb.webp`,
  importZip: (storeId: string, batchId: string) =>
    `${store(storeId)}/imports/${batchId}.zip`,

  productPhoto: (storeId: string, productId: string, ext: string) =>
    `${store(storeId)}/products/${productId}.${ext}`,
  optionPhoto: (storeId: string, optionId: string, ext: string) =>
    `${store(storeId)}/options/${optionId}/photo.${ext}`,
  optionSpread: (storeId: string, optionId: string, ext: string) =>
    `${store(storeId)}/options/${optionId}/spread.${ext}`,
  optionPattern: (storeId: string, optionId: string, ext: string) =>
    `${store(storeId)}/options/${optionId}/pattern.${ext}`,
  /** Imagem de material (miolo, envelope estampado). Id novo a cada envio: produtos guardam a chave. */
  materialImage: (storeId: string, imageId: string, ext: string) =>
    `${store(storeId)}/materials/${imageId}.${ext}`,

  font: (storeId: string | null, fontId: string, ext: string) =>
    storeId
      ? `${store(storeId)}/fonts/${fontId}.${ext}`
      : `platform/fonts/${fontId}.${ext}`,

  customerUploadOriginal: (storeId: string, uploadId: string, ext: string) =>
    `${store(storeId)}/customer-uploads/${uploadId}/original.${ext}`,
  customerUploadWeb: (storeId: string, uploadId: string) =>
    `${store(storeId)}/customer-uploads/${uploadId}/web.webp`,

  orderPrefix: (storeId: string, orderId: string) =>
    `${store(storeId)}/orders/${orderId}/`,
  orderPdf: (storeId: string, orderId: string, version: number) =>
    `${store(storeId)}/orders/${orderId}/pedido-v${version}.pdf`,
  orderItemPdf: (
    storeId: string,
    orderId: string,
    itemId: string,
    version: number,
  ) => `${store(storeId)}/orders/${orderId}/item-${itemId}-v${version}.pdf`,
  orderItemThumb: (storeId: string, itemId: string) =>
    `${store(storeId)}/order-thumbs/${itemId}.webp`,
};
