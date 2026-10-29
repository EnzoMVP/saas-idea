// API pública do editor de capa. Ver ./contract.ts.
export type {
  CoverEditorProps,
  CoverPreview2DProps,
  EditorWarning,
  FontOption,
  ImageRef,
  InsideLayer,
  Preview3DProps,
} from "./contract";
export { CoverEditor } from "./cover-editor";
export { CoverPreview2D } from "./cover-preview-2d";
export { warningMessage } from "./model";
export {
  designImageKeys,
  renderCoverImage,
  renderCoverToCanvas,
} from "./render";
