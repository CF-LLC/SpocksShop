import type { MailMessage } from "@/lib/mail";
import { formatCents } from "@/lib/commerce/money";
import { GIFT_CARD_REDEEM_NOTE } from "./copy";

export type GiftCardMailInput = {
  code: string;
  faceValueCents: number;
  buyerEmail: string;
  recipientEmail: string | null;
  recipientName: string | null;
  message: string | null;
};

function codeBlock(input: GiftCardMailInput): string {
  const who = input.recipientName?.trim();
  const note = input.message?.trim();
  const lines = [
    `Your SpockShop digital gift card is ${formatCents(input.faceValueCents)}.`,
    "",
    `Code: ${input.code}`,
    "",
    GIFT_CARD_REDEEM_NOTE,
    "Enter the code on the checkout page. It can be used across more than one order until the balance is gone.",
  ];
  if (who) lines.push("", `For: ${who}`);
  if (note) lines.push("", `Note: ${note}`);
  lines.push("", "Spock's Resale Shop · Bentonville, Arkansas", "https://spockshop.com/gift-cards");
  return lines.join("\n");
}

/**
 * The code goes to the recipient when one was given, otherwise to the buyer.
 * The buyer always gets a confirmation. Same address means one email that does both.
 * The buyer confirmation also includes the code so a missed recipient email can be resent from their copy.
 */
export function giftCardEmails(input: GiftCardMailInput): MailMessage[] {
  const recipient = input.recipientEmail && input.recipientEmail !== input.buyerEmail ? input.recipientEmail : null;
  if (!recipient) {
    return [
      {
        to: input.buyerEmail,
        tag: "gift-card-code",
        subject: `Your ${formatCents(input.faceValueCents)} SpockShop gift card`,
        text: codeBlock(input),
      },
    ];
  }
  return [
    {
      to: recipient,
      tag: "gift-card-code",
      subject: `A ${formatCents(input.faceValueCents)} SpockShop gift card for you`,
      text: codeBlock(input),
    },
    {
      to: input.buyerEmail,
      tag: "gift-card-receipt",
      subject: `SpockShop gift card sent (${formatCents(input.faceValueCents)})`,
      text: [
        `Thanks for buying a ${formatCents(input.faceValueCents)} SpockShop digital gift card.`,
        `We emailed the code to ${recipient}.`,
        "",
        "A copy of the code is below, in case you need it.",
        "",
        codeBlock(input),
      ].join("\n"),
    },
  ];
}
