import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useState } from "preact/hooks";

const SHADE_NOTE = {
  namespace: "$app:checkout-customizer",
  key: "lipstick-shade-confirmation",
};

export default function checkoutExtension() {
  render(<ShadeConfirmation />, document.body);
}

function ShadeConfirmation() {
  const canSave = shopify.instructions.value.metafields.canSetCartMetafields;
  const existingNote = shopify.appMetafields.value.find(
    (entry) =>
      entry.target.type === "cart" &&
      entry.metafield.namespace === SHADE_NOTE.namespace &&
      entry.metafield.key === SHADE_NOTE.key,
  );
  const [confirmed, setConfirmed] = useState(
    existingNote?.metafield.value === "confirmed",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!canSave) return null;

  async function confirmShade(event) {
    const nextValue = event.currentTarget.checked;
    setConfirmed(nextValue);
    setSaving(true);
    setError("");

    const result = await shopify.applyMetafieldChange(
      nextValue
        ? {
            type: "updateCartMetafield",
            metafield: {
              ...SHADE_NOTE,
              type: "single_line_text_field",
              value: "confirmed",
            },
          }
        : { type: "removeCartMetafield", ...SHADE_NOTE },
    );

    setSaving(false);
    if (result.type === "error") {
      setConfirmed(!nextValue);
      setError("We couldn’t save that just now. Please try again.");
    }
  }

  return (
    <s-section heading="A little beauty check before you go">
      <s-stack gap="base">
        <s-text>
          Ordered a lipstick? Take a moment to check the selected shade in your
          order summary before placing your order.
        </s-text>
        <s-checkbox
          checked={confirmed}
          disabled={saving}
          onChange={confirmShade}
          label="I’ve checked my lipstick shade"
        />
        {error ? <s-text tone="critical">{error}</s-text> : null}
      </s-stack>
    </s-section>
  );
}
