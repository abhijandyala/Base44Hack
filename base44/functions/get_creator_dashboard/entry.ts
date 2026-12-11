import { runMarket } from "../../shared/market/run.ts";
import { handle } from "../../shared/response.ts";

// Marketplace function (see docs/frontend.md and docs/backend.md "Marketplace").
export default handle(({ req, input }) => runMarket("get_creator_dashboard", req, input));
