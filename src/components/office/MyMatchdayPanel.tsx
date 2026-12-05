import { office } from "@/lib/club-office-cloud";
import { MyMatchdayWorkspace, type MyMatchdayProps } from "./MyMatchdayWorkspace";

export function MyMatchdayPanel(props: MyMatchdayProps) {
  return <MyMatchdayWorkspace {...props} answerPersonal={office.answerPersonal} />;
}
