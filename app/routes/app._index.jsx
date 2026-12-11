import { useEffect, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

const DEFAULT_CONFIG = {
  checkoutUpsell: { enabled: true, heading: "FINISH STRONG.", subheading: "Add a little something extra. Your look will thank you.", variantIds: [] },
  rewards: { enabled: false, heading: "A little reward for you", body: "Earn rewards with your ScoutXfit order.", ctaLabel: "Explore rewards", ctaUrl: "" },
  customContent: { enabled: false, heading: "A smooth checkout, every step of the way", body: "Your order is being placed securely. Need help? Contact our team and we’ll be happy to help." },
  lineItemOffers: { enabled: false, heading: "Complete your look", variantIds: [] },
  shippingBar: { enabled: false, threshold: "1500", message: "Free shipping on orders over ₹1,500" },
  dynamicContent: { enabled: false, threshold: "1000", belowText: "Add a little more to unlock a special offer.", aboveText: "Your special offer is unlocked!" },
  staticContent: { enabled: false, heading: "Made for your everyday look", body: "Long lasting colour, comfortable wear, and a little confidence in every swipe." },
  upsellBlock: { enabled: false, heading: "You may also love", variantIds: [] },
  messageBlock: { enabled: false, heading: "A note from ScoutXfit", body: "Thanks for choosing ScoutXfit Beauty." },
  customField: { enabled: false, label: "Describe your concern", placeholder: "Tell us what you’re looking for" },
  lineItemEdit: { enabled: false },
  shippingPayment: { enabled: false, shippingText: "Free shipping on orders over ₹1,500", paymentText: "Secure payment" },
};

const PRODUCT_QUERY = `#graphql
  query CheckoutCustomizerProducts {
    products(first: 100, sortKey: TITLE) {
      nodes {
        id
        title
        featuredImage { url }
        variants(first: 30) { nodes { id title price availableForSale } }
      }
    }
  }
`;

const CONFIG_QUERY = `#graphql
  query CheckoutCustomizerConfig {
    shop { id metafield(namespace: "$app", key: "checkout_config") { value } }
  }
`;

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const [productResponse, configResponse] = await Promise.all([
    admin.graphql(PRODUCT_QUERY),
    admin.graphql(CONFIG_QUERY),
  ]);
  const [productResult, configResult] = await Promise.all([
    productResponse.json(),
    configResponse.json(),
  ]);
  const raw = configResult.data?.shop?.metafield?.value;
  let saved = {};
  try { saved = raw ? JSON.parse(raw) : {}; } catch { saved = {}; }
  const config = Object.fromEntries(
    Object.entries(DEFAULT_CONFIG).map(([key, defaults]) => [key, { ...defaults, ...(saved[key] ?? {}) }]),
  );
  return {
    products: (productResult.data?.products?.nodes ?? []).flatMap((product) =>
      product.variants.nodes.map((variant) => ({
        ...variant,
        productTitle: product.title,
        image: product.featuredImage?.url ?? "",
      })),
    ),
    config,
  };
};

export const action = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  let value;
  try { value = JSON.parse(String(formData.get("config") ?? "{}")); }
  catch { return { ok: false, error: "Settings could not be read. Please try again." }; }

  const shopResponse = await admin.graphql(`#graphql
    query { shop { id } }
  `);
  const shopResult = await shopResponse.json();
  const shopId = shopResult.data?.shop?.id;
  if (!shopId) return { ok: false, error: "Could not find this shop." };

  const response = await admin.graphql(`#graphql
    mutation SaveCheckoutCustomizerConfig($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id }
        userErrors { field message }
      }
    }
  `, { variables: { metafields: [{ ownerId: shopId, namespace: "$app", key: "checkout_config", type: "json", value: JSON.stringify(value) }] } });
  const result = await response.json();
  const errors = result.data?.metafieldsSet?.userErrors ?? [];
  if (errors.length) return { ok: false, error: errors.map((item) => item.message).join(" ") };
  return { ok: true };
};

const GROUPS = [
  { title: "Checkout summary blocks · Checkout-step placements require Shopify Plus", items: [
    ["checkoutUpsell", "Checkout Upsell", "Adds selected products to the order with buyer consent."],
    ["rewards", "Rewards recommendation", "Promotional content for your rewards or loyalty program."],
    ["customContent", "Custom content", "A branded checkout message."],
    ["lineItemOffers", "Line item offers & actions", "Offer selected products as add-ons. Does not edit existing lines."],
    ["shippingBar", "Free shipping bar", "Progress message based on the checkout subtotal."],
    ["dynamicContent", "Dynamic content", "Show different content below or above a subtotal threshold."],
    ["staticContent", "Static content", "A fixed branded checkout message."],
    ["upsellBlock", "Upsell block", "A second configurable product recommendation block."],
    ["messageBlock", "Message block", "A simple branded message block."],
  ] },
  { title: "Shopify Plus · Checkout step blocks", items: [
    ["customField", "Custom field", "Collects checkout information and writes it to the order."],
    ["lineItemEdit", "Line item edit", "Change quantities or remove cart items at checkout."],
    ["shippingPayment", "Shipping & payment icons", "Trust content on shipping or payment steps."],
  ] },
];

function Field({ label, value, onChange, ...props }) {
  return <s-text-field label={label} value={value ?? ""} onChange={(event) => onChange(event.currentTarget.value)} {...props} />;
}

function ProductPicker({ label, ids, products, onChange }) {
  const [search, setSearch] = useState("");
  const selected = new Set(ids ?? []);
  const visibleProducts = products.filter((product) =>
    `${product.productTitle} ${product.title}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-text type="strong">{label}</s-text>
      <s-text-field label="Search products" value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
      <s-stack gap="small" paddingBlockStart="base">
        {visibleProducts.length === 0 ? <s-text tone="subdued">No matching products found.</s-text> : visibleProducts.map((product) => (
          <s-checkbox key={product.id} label={`${product.productTitle}${product.title && product.title !== "Default Title" ? ` · ${product.title}` : ""} — ${product.price}`} checked={selected.has(product.id)} onChange={(event) => {
            const next = new Set(selected);
            if (event.currentTarget.checked) next.add(product.id); else next.delete(product.id);
            onChange([...next].slice(0, 8));
          }} />
        ))}
      </s-stack>
      <s-text tone="subdued">Select up to 8 products. Selected products remain selected when you search.</s-text>
    </s-box>
  );
}

function Settings({ id, config, setConfig, products }) {
  const block = config[id];
  const update = (key, value) => setConfig((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));
  const text = (key, label, multiline = false) => <Field key={key} label={label} value={block[key]} multiline={multiline ? 3 : undefined} onChange={(value) => update(key, value)} />;
  return <s-stack gap="base">
    <s-checkbox label="Enable this block" checked={block.enabled} onChange={(event) => update("enabled", event.currentTarget.checked)} />
    {id === "checkoutUpsell" || id === "upsellBlock" ? <>
      {text("heading", "Heading")}{id === "checkoutUpsell" ? text("subheading", "Supporting text") : null}
      <ProductPicker label="Products to recommend" ids={block.variantIds} products={products} onChange={(value) => update("variantIds", value)} />
    </> : null}
    {id === "lineItemOffers" ? <>
      {text("heading", "Heading")}
      <ProductPicker label="Products to offer" ids={block.variantIds} products={products} onChange={(value) => update("variantIds", value)} />
    </> : null}
    {["rewards", "customContent", "staticContent", "messageBlock"].includes(id) ? <>
      {text("heading", "Heading")}{text("body", "Message", true)}
      {id === "rewards" ? <>{text("ctaLabel", "Button label")}{text("ctaUrl", "Rewards page URL")}</> : null}
    </> : null}
    {id === "shippingBar" ? <>{text("threshold", "Free shipping threshold", false)}{text("message", "Message")}</> : null}
    {id === "dynamicContent" ? <>{text("threshold", "Subtotal threshold")}{text("belowText", "Message below threshold", true)}{text("aboveText", "Message at or above threshold", true)}</> : null}
    {id === "customField" ? <>{text("label", "Field label")}{text("placeholder", "Placeholder")}</> : null}
    {id === "shippingPayment" ? <>{text("shippingText", "Shipping message")}{text("paymentText", "Payment message")}</> : null}
    {id === "lineItemEdit" ? <s-text tone="subdued">Adds quantity controls and remove actions for cart lines. Shopify controls whether this checkout placement is available.</s-text> : null}
  </s-stack>;
}

export default function Index() {
  const { config: initialConfig, products } = useLoaderData();
  const [config, setConfig] = useState(initialConfig);
  const [selected, setSelected] = useState("checkoutUpsell");
  const fetcher = useFetcher();
  const shopify = useAppBridge();
  useEffect(() => { if (fetcher.data?.ok) shopify.toast.show("Checkout blocks saved"); }, [fetcher.data?.ok, shopify]);
  useEffect(() => { if (fetcher.data?.error) shopify.toast.show(fetcher.data.error, { isError: true }); }, [fetcher.data?.error, shopify]);
  const saving = fetcher.state !== "idle";

  return <s-page heading="ScoutXfit checkout blocks">
    <s-button slot="primary-action" variant="primary" loading={saving} onClick={() => fetcher.submit({ config: JSON.stringify(config) }, { method: "post" })}>Save settings</s-button>
    <s-section heading="Manage your checkout blocks">
      <s-paragraph>Configure recommendations and checkout messages here, then place the corresponding blocks in Shopify’s checkout editor. Checkout blocks use Shopify’s native components; set your blush and berry colors in the checkout editor’s branding settings.</s-paragraph>
      {GROUPS.map((group) => <s-section key={group.title} heading={group.title}>
        {group.items.map(([id, title, description]) => <s-box key={id} padding="base" borderWidth="base" borderRadius="base" background={selected === id ? "subdued" : undefined}>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="tertiary" onClick={() => setSelected(id)}>{title}</s-button>
            <s-checkbox label="Enabled" checked={config[id].enabled} onChange={(event) => setConfig((current) => ({ ...current, [id]: { ...current[id], enabled: event.currentTarget.checked } }))} />
          </s-stack>
          <s-text tone="subdued">{description}</s-text>
          {selected === id ? <s-box paddingBlockStart="base"><Settings id={id} config={config} setConfig={setConfig} products={products} /></s-box> : null}
        </s-box>)}
      </s-section>)}
    </s-section>
    <s-section slot="aside" heading="How to add blocks">
      <s-paragraph>Save settings, open Settings → Checkout → Customize, choose your active checkout profile, then add the extension blocks and position them in the order summary.</s-paragraph>
      <s-paragraph>Shopify restricts checkout UI extensions on the information, shipping, and payment steps to Shopify Plus stores. This includes the order-summary block placements in your reference. Thank-you and order-status extensions are separate targets and are not included here.</s-paragraph>
      <s-paragraph>Rewards recommendations and “Kaching” style blocks here are generic blocks managed by this app. They do not connect to another loyalty or upsell app.</s-paragraph>
    </s-section>
  </s-page>;
}

export const headers = (headersArgs) => boundary.headers(headersArgs);
