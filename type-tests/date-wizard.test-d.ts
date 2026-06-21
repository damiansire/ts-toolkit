import { expectTypeOf } from "expect-type";
import DateWizard from "date-wizard-pro";

// Default export is the DateWizard class constructed from a "dd-mm-yyyy" string.
const wiz = new DateWizard("01-01-2020");
expectTypeOf(wiz).toEqualTypeOf<DateWizard>();

// Instance methods.
expectTypeOf(wiz.addDays).parameters.toEqualTypeOf<[number]>();
expectTypeOf(wiz.addDays(1)).toEqualTypeOf<string>();
expectTypeOf(wiz.subtractDays(1)).toEqualTypeOf<string>();
expectTypeOf(wiz.toDate()).toEqualTypeOf<Date>();
expectTypeOf(wiz.getString()).toEqualTypeOf<string>();
expectTypeOf(wiz.getString("yyyy")).toEqualTypeOf<string>();

// Static helpers.
expectTypeOf(DateWizard.addDays("01-01-2020", 1)).toEqualTypeOf<string>();
expectTypeOf(DateWizard.subtractDays("01-01-2020", 1)).toEqualTypeOf<string>();
expectTypeOf(DateWizard.getString("01-01-2020")).toEqualTypeOf<string>();
expectTypeOf(DateWizard.getTodayDate()).toEqualTypeOf<string>();

// Negative: the constructor needs a string.
// @ts-expect-error dateString must be a string.
new DateWizard(20200101);

// Negative: addDays needs a number.
// @ts-expect-error days must be a number.
wiz.addDays("1");
