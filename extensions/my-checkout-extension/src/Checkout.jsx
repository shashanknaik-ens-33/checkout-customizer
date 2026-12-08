import "@shopify/ui-extensions/preact";
import { render } from "preact";

export default function checkoutExtension() {
  render(<CheckoutReassurance />, document.body);
}

function CheckoutReassurance() {
  return (
    <s-banner heading="A smooth checkout, every step of the way" tone="info">
      <s-stack gap="base">
        <s-text>
          Your order is being placed securely. Review your details above and
          choose the delivery option that works best for you.
        </s-text>
        <s-divider />
        <s-text>
          Need help with your order? Contact our team and we’ll be happy to
          help.
        </s-text>
      </s-stack>
    </s-banner>
  );
}
