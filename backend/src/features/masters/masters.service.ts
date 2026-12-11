import { listSharedProducts } from "../references/references.repository.js";
import {
  listDefectReasonMasters,
  listDowntimeReasonMasters,
  listOperationMasters,
  listQualityParameterMasters,
  listRoutingMasters,
  listWorkCentreMasters,
  updateMasterStatus,
  upsertDefectReasonMaster,
  upsertDowntimeReasonMaster,
  upsertOperationMaster,
  upsertQualityParameterMaster,
  upsertRoutingMaster,
  upsertWorkCentreMaster,
} from "./masters.repository.js";
import type {
  DefectReasonMasterInput,
  DowntimeReasonMasterInput,
  MasterTypeKey,
  OperationMasterInput,
  QualityParameterMasterInput,
  RoutingMasterInput,
  WorkCentreMasterInput,
} from "./masters.validation.js";
import type { MasterStatus } from "../../types/domain.js";

export async function getAllProductionMasters() {
  const [
    operations,
    workCentres,
    routings,
    qualityParameters,
    defectReasons,
    downtimeReasons,
    sharedProducts,
  ] = await Promise.all([
    listOperationMasters(false),
    listWorkCentreMasters(false),
    listRoutingMasters(false),
    listQualityParameterMasters(false),
    listDefectReasonMasters(false),
    listDowntimeReasonMasters(false),
    listSharedProducts(),
  ]);

  return {
    operations,
    workCentres,
    routings,
    qualityParameters,
    defectReasons,
    downtimeReasons,
    sharedProducts,
  };
}

export const mastersService = {
  getAllProductionMasters,
  saveOperation: (input: OperationMasterInput, userId: string, id?: string) =>
    upsertOperationMaster(input, userId, id),
  saveWorkCentre: (input: WorkCentreMasterInput, userId: string, id?: string) =>
    upsertWorkCentreMaster(input, userId, id),
  saveRouting: (input: RoutingMasterInput, userId: string, id?: string) =>
    upsertRoutingMaster(input, userId, id),
  saveQualityParameter: (input: QualityParameterMasterInput, userId: string, id?: string) =>
    upsertQualityParameterMaster(input, userId, id),
  saveDefectReason: (input: DefectReasonMasterInput, userId: string, id?: string) =>
    upsertDefectReasonMaster(input, userId, id),
  saveDowntimeReason: (input: DowntimeReasonMasterInput, userId: string, id?: string) =>
    upsertDowntimeReasonMaster(input, userId, id),
  toggleStatus: (masterType: MasterTypeKey, id: string, status: MasterStatus, userId: string) =>
    updateMasterStatus(masterType, id, status, userId),
};
