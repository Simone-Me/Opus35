import { STICKERS } from "./stickers";

const ICONS = Object.fromEntries(STICKERS.map(({ key, Icon }) => [key, Icon]));

function StickerIcon({ name }) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" className={`sticker-icon is-${name}`} />;
}

export default StickerIcon;
