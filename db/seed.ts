import { db } from "./index";
import { skills } from "./schema";

async function seed() {
  await db.insert(skills).values({
  slug: "token-price",
  name: "coingecko-token-price",
  content: `# coingecko-token-price

Retrieve token prices using the CoinGecko API.

## Endpoint
GET https://api.coingecko.com/api/v3/simple/price?ids={id}&vs_currencies={currency}

## Auth
None required.

## Example
\`\`\`
GET https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd
\`\`\`
`,
  }).onConflictDoNothing();

  console.log("Seeded token-price skill.");
}

seed().then(() => process.exit(0));
