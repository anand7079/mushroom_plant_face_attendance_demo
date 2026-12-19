# Admin attendance and payments

## Payroll

Generate payroll for one employee and an inclusive date range. The report uses the employee's saved rate. A day counts as present when a check-in and a later check-out exist on the same company-local date. Incomplete days contribute no hours or days. Generating payroll saves a report and does not mark a payment.

Existing payroll records retain their original hourly amounts. The new daily fields and present-day count default to zero for records created before migration V8.

## Employee rates

Use View rate to inspect an employee's hourly and daily rates. Use Update rate to select a rate type and amount. Saving sets the other rate to zero. New employees can receive a rate during creation. A blank amount defaults to zero. Payroll and payment estimates use the current saved rate, including for earlier unpaid attendance. Previously saved payroll and payment records retain their recorded rates.

Joining date is required for new employees. Their initial paid-through date is the day before joining. This is a starting date for calculations and does not create a payment record. Migration V9 initializes this date for existing employees with a joining date and sets their rates to zero. Set their rates with Update rate.

## Attendance lookup

Choose a particular day to view all active employees or one employee. Choose employee date range to view each date for one employee, including dates without attendance. The range supports up to ten years.

## Payments

Open Payment to check all active employees or select one employee. Filter by name, code, or payment status. The last payment date is the date the payment was recorded. Paid through is the final attendance date covered by that payment.

To record a payment, select an employee and payment-through date, then check the due estimate. Enter the actual amount and mark payment. The estimate starts the day after the last paid-through date. For a first payment it starts on the joining date when available. Legacy employees without a joining date start at their earliest attendance. Only completed days contribute to the estimate.

Recording a payment settles all completed attendance through the selected date regardless of the amount entered. Partial balances are not tracked. A payment date must advance beyond the last paid-through date and cannot be in the future. Employees with completed attendance after the last paid-through date show as unpaid.

## Download attendance report

Take backup downloads a PDF for the last 1, 2, 3, 7 or 10 calendar days, including today in the company time zone. It lists employee joining dates, payment status, paid-through dates and absent dates. A missing recorded check-in counts as absent from the joining date onward, including weekends and holidays. Inactive employees are listed without inferred absences because historical employment status is not tracked.

The PDF is a report for reference. It cannot restore the database.

## Deployment

Deploy the Java backend and frontend together. Flyway applies pending migrations V8 and V9 on backend startup. No Python changes are required. Take a database backup before deployment and confirm the migrations complete before using payments.
