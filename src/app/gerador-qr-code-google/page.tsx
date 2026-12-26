import { SITE_URL } from "@/lib/site";
import Generator from "./generator";
import "../landing.css";

export const metadata = {
  title: "Gerador gratuito de QR Code para avaliações no Google",
  description:
    "Encontre sua empresa ou cole o link do Google Maps e baixe um QR Code em PNG para imprimir. Sem cadastro.",
  alternates: { canonical: SITE_URL + "/gerador-qr-code-google" },
};

export default function Page() {
  return <Generator />;
}
