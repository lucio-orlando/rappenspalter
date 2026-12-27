import { Global, Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { AuthController } from './auth/auth.controller.js'
import { AuthGuard } from './auth/auth.guard.js'
import { AuthService } from './auth/auth.service.js'
import { LoginLog } from './auth/login-log.js'
import { PasswordResets } from './auth/password-reset.service.js'
import { LoginRateLimit } from './auth/rate-limit.js'
import { PasswordProof } from './auth/password-proof.js'
import { SecretChange } from './auth/secret-change.js'
import { SecondStep } from './auth/second-step.service.js'
import { Sessions } from './auth/sessions.js'
import { BillsController } from './bills/bills.controller.js'
import { BillsService } from './bills/bills.service.js'
import { CheckInController } from './checkins/checkin.controller.js'
import { CheckInService } from './checkins/checkin.service.js'
import { BackupWatch } from './common/backup-watch.js'
import { Clock } from './common/clock.js'
import { OpenDemo } from './demo/open-demo.service.js'
import { ErrorFilter } from './common/error.filter.js'
import { ForecastController } from './forecast/forecast.controller.js'
import { ForecastService } from './forecast/forecast.service.js'
import { HealthController } from './common/health.controller.js'
import { OneAtATime } from './common/one-at-a-time.js'
import { PrismaService } from './common/prisma.service.js'
import { AccountsService } from './household/accounts.service.js'
import { HouseholdController } from './household/household.controller.js'
import { CategoriesService } from './household/categories.service.js'
import { HouseholdService } from './household/household.service.js'
import { GoalsController } from './goals/goals.controller.js'
import { GoalsService } from './goals/goals.service.js'
import { ImportController } from './imports/import.controller.js'
import { ImportService } from './imports/import.service.js'
import { LedgerController } from './ledger/ledger.controller.js'
import { LedgerReader } from './ledger/ledger.reader.js'
import { LedgerWriter } from './ledger/ledger.writer.js'
import { Relinker } from './ledger/relink.js'
import { SortAgain } from './ledger/sort-again.js'
import { TransferMarks } from './ledger/transfer-marks.js'
import { Mailer } from './mail/mailer.js'
import { OverviewController } from './overview/overview.controller.js'
import { OverviewService } from './overview/overview.service.js'
import { TrendsController } from './overview/trends.controller.js'
import { TrendsService } from './overview/trends.service.js'
import { YearController } from './overview/year.controller.js'
import { YearService } from './overview/year.service.js'
import { ReviewController } from './review/review.controller.js'
import { ReviewService } from './review/review.service.js'
import { SavingsController } from './savings/savings.controller.js'
import { SavingsService } from './savings/savings.service.js'
import { SetupController } from './setup/setup.controller.js'
import { SetupService } from './setup/setup.service.js'
import { SimulatorController } from './simulator/simulator.controller.js'
import { SharedCostsController } from './shared-costs/shared-costs.controller.js'
import { SharedCostsService } from './shared-costs/shared-costs.service.js'
import { SimulatorService } from './simulator/simulator.service.js'
import { TagsController } from './tags/tags.controller.js'
import { TagsService } from './tags/tags.service.js'

@Global()
@Module({
  providers: [PrismaService, Clock, LedgerReader],
  exports: [PrismaService, Clock, LedgerReader],
})
export class CommonModule {}

@Module({ imports: [CommonModule], controllers: [AuthController, SetupController], providers: [AuthService, SetupService, LoginRateLimit, Sessions, PasswordProof, SecondStep, PasswordResets, LoginLog, Mailer, BackupWatch, SecretChange, OpenDemo], exports: [Sessions] })
export class AuthModule {}

@Module({
  imports: [CommonModule],
  controllers: [LedgerController, HouseholdController, TagsController],
  providers: [LedgerWriter, Relinker, SortAgain, TransferMarks, SharedCostsService, HouseholdService, AccountsService, CategoriesService, TagsService],
  exports: [LedgerWriter, Relinker, SortAgain, SharedCostsService, HouseholdService, AccountsService, CategoriesService, TagsService],
})
export class LedgerModule {}

@Module({
  imports: [LedgerModule],
  controllers: [ImportController, ReviewController],
  providers: [ImportService, ReviewService],
  exports: [ImportService, ReviewService],
})
export class ImportModule {}

@Module({
  imports: [LedgerModule],
  controllers: [BillsController, SavingsController, SimulatorController, ForecastController, GoalsController, SharedCostsController],
  providers: [BillsService, SavingsService, SimulatorService, ForecastService, GoalsService],
  exports: [BillsService, SavingsService],
})
export class PlanningModule {}

@Module({
  imports: [LedgerModule, ImportModule, PlanningModule],
  controllers: [OverviewController, YearController, TrendsController, CheckInController],
  providers: [OverviewService, YearService, TrendsService, CheckInService],
})
export class MonthModule {}

@Module({
  imports: [CommonModule, AuthModule, LedgerModule, ImportModule, PlanningModule, MonthModule],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: OneAtATime },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
