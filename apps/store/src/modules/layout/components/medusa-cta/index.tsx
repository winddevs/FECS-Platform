import { useTranslations } from "next-intl";

const BRAND_NAME = "Bibae Studios";

const MedusaCTA = () => {
  const t = useTranslations("layout.footer");

  return (
    <p className="flex items-center gap-x-1">
      {t("poweredBy")} <span>{BRAND_NAME}</span>
    </p>
  );
};

export default MedusaCTA;
