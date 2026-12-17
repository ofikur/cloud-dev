import InviteGateView from "@/components/InviteGateView";

export default function InviteCodePage({
  params,
}: {
  params: { code: string };
}) {
  return <InviteGateView initialCode={params.code} />;
}
