import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
const FEATURE = "lineItemOffers";
const KIND = "products";
const QUERY = `#graphql
  query Offers($ids: [ID!]!) { nodes(ids: $ids) { ... on ProductVariant { id title availableForSale image { url altText } price { amount currencyCode } product { id title vendor } } } }
`;
export default function extension() { render(<Block />, document.body); }
function readConfig() {
  try {
    const metafield = shopify.appMetafields.value.find((entry) => entry.metafield.namespace === "$app" && entry.metafield.key === "checkout_config");
    return JSON.parse(metafield?.metafield.value ?? "{}");
  } catch { return {}; }
}
function Block() {
  const config = readConfig()[FEATURE] ?? {};
  const [offers, setOffers] = useState([]);
  const [busy, setBusy] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (KIND !== "products") return;
    let cancelled = false;
    const ids = config.variantIds ?? [];
    if (!ids.length) { setOffers([]); return; }
    shopify.query(QUERY, { variables: { ids } }).then(({ data }) => {
      const inCart = new Set(shopify.lines.value.map((line) => line.merchandise.product?.id).filter(Boolean));
      if (!cancelled) setOffers((data?.nodes ?? []).filter((item) => item?.availableForSale && item.product && !inCart.has(item.product.id)));
    }).catch(() => { if (!cancelled) setError("Offers could not be loaded."); });
    return () => { cancelled = true; };
  }, [JSON.stringify(config.variantIds ?? [])]);
  if (!config.enabled) return null;
  if (KIND === "content") return <s-section><s-stack gap="base"><s-heading>{config.heading || "ScoutXfit Beauty"}</s-heading><s-text>{config.body || ""}</s-text>{FEATURE === "rewards" && config.ctaUrl ? <s-button href={config.ctaUrl}>{config.ctaLabel || "Explore rewards"}</s-button> : null}</s-stack></s-section>;
  if (KIND === "shipping") {
    const subtotal = Number(shopify.cost.subtotalAmount.value.amount);
    const threshold = Number(config.threshold || 0);
    const left = Math.max(0, threshold - subtotal);
    const currency = shopify.cost.subtotalAmount.value.currencyCode;
    const money = new Intl.NumberFormat(undefined, { style: "currency", currency }).format(left);
    return <s-section><s-stack gap="base"><s-heading>{left > 0 ? config.message || `Free shipping at ${threshold}` : "You unlocked free shipping"}</s-heading><s-progress value={threshold > 0 ? Math.min(100, subtotal / threshold * 100) : 100} max={100} /><s-text>{left > 0 ? `Add ${money} more to qualify for free shipping.` : "Your order qualifies for free shipping."}</s-text></s-stack></s-section>;
  }
  if (KIND === "dynamic") {
    const subtotal = Number(shopify.cost.subtotalAmount.value.amount);
    const content = subtotal >= Number(config.threshold || 0) ? config.aboveText : config.belowText;
    return content ? <s-section><s-text>{content}</s-text></s-section> : null;
  }
  if (KIND === "field") return <s-section><s-stack gap="base"><s-heading>{config.label || "Custom field"}</s-heading><s-text-field label={config.label || "Custom field"} placeholder={config.placeholder || ""} value={value} onChange={(event) => { const next = event.currentTarget.value; setValue(next); if (shopify.instructions.value.attributes.canUpdateAttributes) shopify.applyAttributeChange({ type: "updateAttribute", key: "ScoutXfit note", value: next }); }} /><s-text tone="subdued">This note will be saved with the checkout details.</s-text></s-stack></s-section>;
  if (KIND === "edit") return <s-section><s-stack gap="base"><s-heading>Review your items</s-heading>{shopify.lines.value.map((line) => <s-stack key={line.id} direction="inline" gap="base" alignItems="center"><s-product-thumbnail src={line.merchandise.image?.url} alt={line.merchandise.title} size="small"/><s-text>{line.merchandise.title} · {line.quantity}</s-text><s-button disabled={!shopify.instructions.value.lines.canUpdateCartLine || busy === line.id || line.quantity <= 1} onClick={async () => { setBusy(line.id); const result = await shopify.applyCartLinesChange({ type: "updateCartLine", id: line.id, quantity: line.quantity - 1 }); setBusy(""); if (result.type === "error") setError("Quantity could not be changed."); }}>−</s-button><s-button disabled={!shopify.instructions.value.lines.canUpdateCartLine || busy === line.id} onClick={async () => { setBusy(line.id); const result = await shopify.applyCartLinesChange({ type: "updateCartLine", id: line.id, quantity: line.quantity + 1 }); setBusy(""); if (result.type === "error") setError("Quantity could not be changed."); }}>+</s-button><s-button disabled={!shopify.instructions.value.lines.canRemoveCartLine || busy === line.id} onClick={async () => { setBusy(line.id); const result = await shopify.applyCartLinesChange({ type: "removeCartLine", id: line.id, quantity: line.quantity }); setBusy(""); if (result.type === "error") setError("Item could not be removed."); }}>Remove</s-button></s-stack>)}{error ? <s-text tone="critical">{error}</s-text> : null}</s-stack></s-section>;
  return <s-section><s-stack gap="base"><s-heading>{config.heading || "Complete your look"}</s-heading>{config.subheading ? <s-text>{config.subheading}</s-text> : null}{offers.map((variant) => <s-stack key={variant.id} direction="inline" gap="base" alignItems="center"><s-product-thumbnail src={variant.image?.url} alt={variant.image?.altText || variant.product.title} size="small"/><s-stack gap="small" inlineSize="fill"><s-text type="strong">{variant.product.title}{variant.title !== "Default Title" ? ` · ${variant.title}` : ""}</s-text>{variant.product.vendor ? <s-text tone="subdued">{variant.product.vendor}</s-text> : null}<s-text>{new Intl.NumberFormat(undefined, { style: "currency", currency: variant.price.currencyCode }).format(Number(variant.price.amount))}</s-text></s-stack><s-button variant="primary" disabled={busy === variant.id || !shopify.instructions.value.lines.canAddCartLine} onClick={async () => { setBusy(variant.id); const result = await shopify.applyCartLinesChange({ type: "addCartLine", merchandiseId: variant.id, quantity: 1 }); setBusy(""); if (result.type === "error") setError("This item could not be added. Please try again."); else setOffers((current) => current.filter((item) => item.id !== variant.id)); }}>{busy === variant.id ? "Adding…" : "Add"}</s-button></s-stack>)}{error ? <s-text tone="critical">{error}</s-text> : null}</s-stack></s-section>;
}
