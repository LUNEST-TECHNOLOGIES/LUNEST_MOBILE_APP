import { TAB_ICONS } from "./tabIcons";

// NativeTabs icon props: the same bundled PNGs on iOS and Android (tinted by the
// tab bar's iconColor), matching the web/PWA bottom nav exactly. The first
// argument (former SF Symbol names) is kept only for call-site compatibility.
// Avoid VectorIcon/`md`: both download a font at runtime and can fail to load.
export const nativeTabIcon = (_sf, outline, filled) => ({
  src: { default: TAB_ICONS[outline], selected: TAB_ICONS[filled] },
  renderingMode: "template",
});
