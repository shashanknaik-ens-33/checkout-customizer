import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

const OFFER_QUERY = `#graphql
  query CheckoutCrossSell($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on ProductVariant {
        id
        title
        availableForSale
        image {
          url
          altText
        }
        price {
          amount
          currencyCode
        }
        product {
          id
          title
          vendor
        }
      }
    }
  }
`;

export default function checkoutExtension() {
  render(<ProductCrossSell />, document.body);
}

function ProductCrossSell() {
  const settings = shopify.settings.value ?? {};
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const variantIds = [settings.offer_one, settings.offer_two].filter(
      (id) => typeof id === "string" && id.startsWith("gid://shopify/ProductVariant/"),
    );

    async function loadOffers() {
      if (variantIds.length === 0) {
        setOffers([]);
        setLoading(false);
        return;
      }

      try {
        const { data, errors } = await shopify.query(OFFER_QUERY, {
          variables: { ids: variantIds },
        });
        if (errors?.length) throw new Error("Unable to load selected products");

        const cartProductIds = new Set(
          shopify.lines.value.map((line) => line.merchandise.product?.id).filter(Boolean),
        );
        const products = (data?.nodes ?? []).filter(
          (variant) =>
            variant?.availableForSale &&
            variant.product &&
            !cartProductIds.has(variant.product.id),
        );

        if (!cancelled) setOffers(products);
      } catch {
        if (!cancelled) setError("We couldn’t load the selected offers. Try refreshing checkout.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOffers();
    return () => {
      cancelled = true;
    };
  }, [settings.offer_one, settings.offer_two]);

  async function addOffer(variant) {
    setAddingId(variant.id);
    setMessage("");
    setError("");

    const result = await shopify.applyCartLinesChange({
      type: "addCartLine",
      merchandiseId: variant.id,
      quantity: 1,
    });

    setAddingId("");
    if (result.type === "error") {
      setError("This item couldn’t be added. Please try again.");
      return;
    }

    setOffers((current) => current.filter((offer) => offer.id !== variant.id));
    setMessage(`${variant.product.title} added to your order.`);
  }

  if (loading) return null;
  if (offers.length === 0 && !error && !message) return null;

  return (
    <s-section>
      <s-stack gap="base">
        <s-heading>FINISH STRONG.</s-heading>
        <s-text>Add a little something extra. Your look will thank you.</s-text>
        {offers.map((variant) => {
          const price = new Intl.NumberFormat(undefined, {
            style: "currency",
            currency: variant.price.currencyCode,
          }).format(Number(variant.price.amount));
          const variantName =
            variant.title && variant.title !== "Default Title"
              ? ` · ${variant.title}`
              : "";

          return (
            <s-stack key={variant.id} direction="inline" gap="base" alignItems="center">
              <s-product-thumbnail
                src={variant.image?.url}
                alt={variant.image?.altText || variant.product.title}
                size="small"
              />
              <s-stack gap="small" inlineSize="fill">
                <s-text type="strong">
                  {variant.product.title}{variantName}
                </s-text>
                {variant.product.vendor ? (
                  <s-text tone="subdued">{variant.product.vendor}</s-text>
                ) : null}
                <s-text>{price}</s-text>
              </s-stack>
              <s-button
                variant="primary"
                disabled={
                  addingId === variant.id ||
                  !shopify.instructions.value.lines.canAddCartLine
                }
                onClick={() => addOffer(variant)}
              >
                {addingId === variant.id ? "Adding…" : "Add"}
              </s-button>
            </s-stack>
          );
        })}
        {error ? <s-text tone="critical">{error}</s-text> : null}
        {message ? <s-text>{message}</s-text> : null}
      </s-stack>
    </s-section>
  );
}
