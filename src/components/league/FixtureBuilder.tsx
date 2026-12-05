import { createFixtures, type PlatformDashboardData } from "@/lib/platform-cloud";
import { FixtureBuilderView } from "./FixtureBuilderView";

type RunAction = <T>(action: () => Promise<T>) => Promise<T>;

/** Live adapter; the shared form does not import a cloud mutation. */
export function FixtureBuilder({ data, run }: { data: PlatformDashboardData; run: RunAction }) {
  return <FixtureBuilderView data={data} onCreate={(input) => run(() => createFixtures(input))} />;
}
