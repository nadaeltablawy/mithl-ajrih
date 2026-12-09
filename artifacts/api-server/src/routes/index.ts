import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import givingRouter from "./giving";
import charityRouter from "./charity";
import restaurantRouter from "./restaurant";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(givingRouter);
router.use(charityRouter);
router.use(restaurantRouter);
router.use(storageRouter);

export default router;
