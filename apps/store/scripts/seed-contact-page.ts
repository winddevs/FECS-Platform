/**
 * Creates the published /contact page and its localized forms. Safe to repeat.
 *
 *   cd apps/store
 *   pnpm exec payload run scripts/seed-contact-page.ts
 *
 * Requires the same environment as the app (DATABASE_URL, PAYLOAD_SECRET, ...).
 */
import config from "@payload-config";
import { getPayload } from "payload";

const PAGE_SLUG = "contact";
const PAGE_TITLE = "Liên hệ";

const copy = {
  vi: {
    formTitle: "Form liên hệ",
    submitLabel: "Gửi liên hệ",
    intro: [
      "Liên hệ với chúng tôi",
      "Để lại thông tin và nội dung cần hỗ trợ. Chúng tôi sẽ phản hồi qua email bạn cung cấp.",
    ],
    confirmation: [
      "Cảm ơn bạn đã liên hệ.",
      "Chúng tôi đã nhận được thông tin và sẽ phản hồi qua email bạn cung cấp.",
    ],
    fields: {
      fullName: "Họ và tên",
      email: "Email",
      phone: "Số điện thoại",
      message: "Nội dung",
    },
  },
  en: {
    formTitle: "Contact form",
    submitLabel: "Send message",
    intro: [
      "Contact us",
      "Leave your details and how we can help. We will reply to the email address you provide.",
    ],
    confirmation: [
      "Thank you for contacting us.",
      "We have received your message and will reply to the email address you provided.",
    ],
    fields: {
      fullName: "Full name",
      email: "Email",
      phone: "Phone number",
      message: "Message",
    },
  },
} as const;

type Locale = keyof typeof copy;

const paragraph = (text: string) => ({
  type: "paragraph" as const,
  format: "" as const,
  indent: 0,
  version: 1,
  direction: "ltr" as const,
  children: [
    {
      type: "text",
      text,
      version: 1,
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
    },
  ],
});

const heading = (text: string) => ({
  type: "heading" as const,
  tag: "h1" as const,
  format: "" as const,
  indent: 0,
  version: 1,
  direction: "ltr" as const,
  children: [
    {
      type: "text",
      text,
      version: 1,
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
    },
  ],
});

const richText = (
  children: ReturnType<typeof heading | typeof paragraph>[]
) => ({
  root: {
    type: "root" as const,
    format: "" as const,
    indent: 0,
    version: 1,
    direction: "ltr" as const,
    children,
  },
});

const buildFormData = (locale: Locale) => {
  const text = copy[locale];

  return {
    title: text.formTitle,
    fields: [
      {
        name: "full-name",
        blockType: "text" as const,
        label: text.fields.fullName,
        required: true,
        width: 100,
      },
      {
        name: "email",
        blockType: "email" as const,
        label: text.fields.email,
        required: true,
        width: 100,
      },
      {
        name: "phone",
        blockType: "number" as const,
        label: text.fields.phone,
        required: false,
        width: 100,
      },
      {
        name: "message",
        blockType: "textarea" as const,
        label: text.fields.message,
        required: true,
        width: 100,
      },
    ],
    submitButtonLabel: text.submitLabel,
    confirmationType: "message" as const,
    confirmationMessage: richText([
      heading(text.confirmation[0]),
      paragraph(text.confirmation[1]),
    ]),
  };
};

const buildLayout = (locale: Locale, formId: number) => {
  const text = copy[locale];

  return [
    {
      blockType: "formBlock" as const,
      enableIntro: true,
      form: formId,
      introContent: richText([
        heading(text.intro[0]),
        paragraph(text.intro[1]),
      ]),
    },
  ];
};

const payload = await getPayload({ config });
const context = { disableRevalidate: true };

const upsertForm = async (locale: Locale): Promise<number> => {
  const data = buildFormData(locale);
  const existing = await payload.find({
    collection: "forms",
    locale,
    where: { title: { equals: data.title } },
    limit: 1,
    overrideAccess: true,
  });

  if (existing.docs[0]) {
    const form = await payload.update({
      collection: "forms",
      id: existing.docs[0].id,
      locale,
      data,
      overrideAccess: true,
      context,
    });
    return form.id;
  }

  const form = await payload.create({
    collection: "forms",
    locale,
    data,
    overrideAccess: true,
    context,
  });
  return form.id;
};

const formIds = {
  vi: await upsertForm("vi"),
  en: await upsertForm("en"),
};

const existingPage = await payload.find({
  collection: "pages",
  locale: "vi",
  where: { slug: { equals: PAGE_SLUG } },
  limit: 1,
  draft: true,
  overrideAccess: true,
});

let pageId: number;

if (existingPage.docs[0]) {
  pageId = existingPage.docs[0].id;
} else {
  const page = await payload.create({
    collection: "pages",
    locale: "vi",
    data: {
      title: PAGE_TITLE,
      slug: PAGE_SLUG,
      _status: "published",
      hero: { type: "none" },
      layout: buildLayout("vi", formIds.vi),
    },
    overrideAccess: true,
    context,
  });
  pageId = page.id;
}

await payload.update({
  collection: "pages",
  id: pageId,
  locale: "vi",
  data: {
    title: PAGE_TITLE,
    slug: PAGE_SLUG,
    _status: "published",
    layout: buildLayout("vi", formIds.vi),
  },
  overrideAccess: true,
  context,
});

await payload.update({
  collection: "pages",
  id: pageId,
  locale: "en",
  data: {
    _status: "published",
    layout: buildLayout("en", formIds.en),
  },
  overrideAccess: true,
  context,
});

payload.logger.info(
  `Published /${PAGE_SLUG} with forms vi=${formIds.vi}, en=${formIds.en}`
);

process.exit(0);
