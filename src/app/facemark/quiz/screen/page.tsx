import { publicBaseUrl } from "@/lib/public-url";
import QRCode from "qrcode";
import { QuizScreen } from "@/components/quiz/QuizScreen";
import { requireStaff } from "@/lib/staff";

const baseUrl = publicBaseUrl;

/** The quiz on the projector: open it on the hall's computer, signed in to the panel. */
export default async function QuizScreenPage() {
  await requireStaff("/facemark/quiz/screen");
  const joinUrl = `${await baseUrl()}/quiz`;
  const qrSvg = await QRCode.toString(joinUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f2557", light: "#ffffff" } });
  return <QuizScreen qrSvg={qrSvg} joinUrl={joinUrl} />;
}
