import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import storageRouter from "./storage";
import coursesRouter from "./courses";
import modulesRouter from "./modules";
import materialsRouter from "./materials";
import enrollmentsRouter from "./enrollments";
import progressRouter from "./progress";
import usersRouter from "./users";
import adminRouter from "./admin";
import journalRouter from "./journal";
import analystOperatorRouter from "./analyst-operator";
import priceActionRouter from "./price-action";
import weeklyComparisonRouter from "./weekly-comparison";
import realTimeRouter from "./real-time";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(storageRouter);
router.use(coursesRouter);
router.use(modulesRouter);
router.use(materialsRouter);
router.use(enrollmentsRouter);
router.use(progressRouter);
router.use(usersRouter);
router.use(adminRouter);
router.use(journalRouter);
router.use(analystOperatorRouter);
router.use(priceActionRouter);
router.use(weeklyComparisonRouter);
router.use(realTimeRouter);

export default router;
