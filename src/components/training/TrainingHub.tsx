import { useMemo } from "react";
import { getCloudClient } from "@/lib/cloud";
import { cloudTrainingOperations } from "@/lib/training-cloud";
import { TrainingWorkspace, type TrainingProps } from "./TrainingWorkspace";

export function TrainingHub(props: TrainingProps) {
  const db = getCloudClient();
  const operations = useMemo(
    () => cloudTrainingOperations(props.organisationId, db),
    [props.organisationId, db],
  );
  return <TrainingWorkspace {...props} operations={operations} />;
}
