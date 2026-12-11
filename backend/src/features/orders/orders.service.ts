import { NotFoundError } from "../../errors/app-error.js";
import type { AuthenticatedUser } from "../../types/domain.js";
import {
  createManualOrder,
  createScmMaterialRequest,
  findOrderDetailsById,
  listOrders,
} from "./orders.repository.js";
import type {
  CreateManualOrderInput,
  ListOrdersQuery,
  SubmitMaterialRequestInput,
} from "./orders.validation.js";

export const ordersService = {
  listOrders: (query: ListOrdersQuery) => listOrders(query),

  async getOrderDetails(orderId: string) {
    const details = await findOrderDetailsById(orderId);
    if (!details) {
      throw new NotFoundError("Production Order not found.");
    }
    return details;
  },

  createManualOrder: (input: CreateManualOrderInput, actor: AuthenticatedUser) =>
    createManualOrder(input, actor),

  submitMaterialRequest: (
    orderId: string,
    materialId: string,
    input: SubmitMaterialRequestInput,
    actor: AuthenticatedUser,
  ) => {
    const params: Parameters<typeof createScmMaterialRequest>[0] = {
      orderId,
      materialId,
      requestedQty: input.requestedQty,
      actor,
    };
    if (input.remarks !== undefined) {
      params.remarks = input.remarks;
    }
    return createScmMaterialRequest(params);
  },
};
