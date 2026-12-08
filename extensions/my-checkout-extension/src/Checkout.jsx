import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

const RECOMMENDATIONS_QUERY = `#graphql
  query CheckoutRecommendations($productId: ID!) {
    productRecommendations(productId: $productId, intent: RELATED) {
      id
      title
      availableForSale
      featuredImage {
        url
        altText
      }
      priceRange {
        minVariantPrice {
          amount
          currencyCode
        }
      }
      variants(first: 1) {
        nodes {
          id
          availableForSale
        }
      }
    }
  }
`;

export default function checkoutExtension() {
  render(<ProductCrossSell />, document.body);
}

function ProductCrossSell() {
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState("");
  const [message, setMessage] = useState("");
  const lines = shopify.lines.value;

  useEffect(() => {
    let cancelled = false;

    async function loadRecommendations() {
      const makeupLine = lines.find((line) =>
        /lipstick|lip gloss|makeup|cosmetic/i.test(
          `${line.merchandise.product?.title ?? ""} ${line.merchandise.title ?? ""}`,
        ),
      );

      if (!makeupLine) {
        setRecommendations([]);
        setLoading(false);
        return;
      }

      try {
        const { data, errors } = await shopify.query(RECOMMENDATIONS_QUERY, {
          variables: { productId: makeupLine.merchandise.product.id },
        });

        if (cancelled) return;
        if (errors?.length) throw new Error("Recommendations unavailable");

        const cartProductIds = new Set(
          lines.map((line) => line.merchandise.product?.id).filter(Boolean),
        );
        const offers = (data?.productRecommendations ?? [])
          .filter(
            (product) =>
              product.availableForSale &&
              !cartProductIds.has(product.id) &&
              product.variants.nodes[0]?.availableForSale,
          )
          .slice(0, 2);

        setRecommendations(offers);
      } catch (error) {
        if (!cancelled) setRecommendations([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadRecommendations();
    return () => {
      cancelled = true;
    };
  }, []);

  async function addOffer(product) {
    const variant = product.variants.nodes[0];
    setAddingId(product.id);
    setMessage("");

    const result = await shopify.applyCartLinesChange({
      type: "addCartLine",
      merchandiseId: variant.id,
      quantity: 1,
    });

    setAddingId("");
    if (result.type === "error") {
      setMessage("This item couldn’t be added. Please try again.");
      return;
    }

    setRecommendations((current) => current.filter((item) => item.id !== product.id));
    setMessage(`${product.title} added to your order.`);
  }

  if (loading || recommendations.length === 0) return null;

  return (
    <s-section heading="Complete your beauty routine">
      <s-stack gap="base">
        <s-text>A little something extra to pair with your lipstick.</s-text>
        {recommendations.map((product) => {
          const price = product.priceRange.minVariantPrice;
          const formattedPrice = new Intl.NumberFormat(undefined, {
            style: "currency",
            currency: price.currencyCode,
          }).format(Number(price.amount));

          return (
            <s-stack key={product.id} direction="inline" gap="base" alignItems="center">
              {product.featuredImage?.url ? (
                <s-image
                  src={product.featuredImage.url}
                  alt={product.featuredImage.altText || product.title}
                  aspectRatio="1"
                  inlineSize="60px"
                />
              ) : null}
              <s-stack gap="small" inlineSize="fill">
                <s-text type="strong">{product.title}</s-text>
                <s-text>{formattedPrice}</s-text>
              </s-stack>
              <s-button
                variant="secondary"
                disabled={addingId === product.id || !shopify.instructions.value.lines.canAddCartLine}
                onClick={() => addOffer(product)}
              >
                {addingId === product.id ? "Adding…" : "Add"}
              </s-button>
            </s-stack>
          );
        })}
        {message ? <s-text>{message}</s-text> : null}
      </s-stack>
    </s-section>
  );
}
