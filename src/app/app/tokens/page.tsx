import { providerStatus } from "@/lib/ai/provider";
import { Page } from "@/components/page";
import { TokenLab } from "@/components/token-lab";

export const metadata = { title: "Tokens" };

export default function TokensPage() {
  return (
    <Page title="Tokens" intro="Same request, fewer tokens. Every cut is checked so nothing you asked for is lost.">
      <TokenLab modelReady={providerStatus().configured} />
    </Page>
  );
}
