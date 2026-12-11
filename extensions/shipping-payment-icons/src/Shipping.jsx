import "@shopify/ui-extensions/preact";
import { render } from "preact";
export default function extension() {
  render(<TrustMessage />, document.body);
}
function TrustMessage() {
  let config = {};
  try {
    const entry = shopify.appMetafields.value.find((item) => item.metafield.namespace === "$app" && item.metafield.key === "checkout_config");
    config = JSON.parse(entry?.metafield.value ?? "{}").shippingPayment ?? {};
  } catch {}
  if (!config.enabled) return null;
  return <s-section><s-stack direction="inline" gap="base" alignItems="center"><s-text>🚚</s-text><s-text>{config.shippingText || ""}</s-text></s-stack></s-section>;
}
