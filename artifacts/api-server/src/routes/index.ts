import { Router, type IRouter } from "express";
import healthRouter from "./health";
import givingRouter from "./giving";

const router: IRouter = Router();

router.use(healthRouter);
router.use(givingRouter);

export default router;
