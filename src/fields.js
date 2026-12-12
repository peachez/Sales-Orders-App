// ---------------------------------------------------------------------------
// FIELD DEFINITIONS - edit these lists to add/remove/reorder form fields.
//
// CUSTOMER_FIELDS become columns on the "Customers" sheet tab.
// ORDER_FIELDS become columns on the "Orders" sheet tab.
// The column header in the sheet is the `key`. New keys are added to the
// sheet automatically the first time a record using them is saved.
//
// type: 'text' | 'tel' | 'number' | 'money' | 'select' | 'textarea' | 'date'
//
// select fields take `options`. Add `allowOther: true` to get an "Other..."
// choice that reveals a text box. Anything typed there is saved with the order
// and shows up as a normal dropdown choice from then on.
// ---------------------------------------------------------------------------
export const CUSTOMER_FIELDS = [
  { key: 'firstName', label: 'First name', type: 'text', required: true, autoComplete: 'off' },
  { key: 'lastName', label: 'Last name', type: 'text', required: true, autoComplete: 'off' },
  { key: 'phone', label: 'Phone', type: 'tel', autoComplete: 'off' },
  { key: 'address', label: 'Address', type: 'text', autoComplete: 'off' },
  { key: 'notes', label: 'Customer notes', type: 'textarea' },
];

export const ORDER_FIELDS = [
  { key: 'orderDate', label: 'Order date', type: 'date', required: true, default: 'today' },
  { key: 'item', label: 'Item', type: 'text', required: true },
  { key: 'amountPaid', label: 'Amount paid', type: 'money', required: true },
  {
    key: 'paymentMethod',
    label: 'How paid',
    type: 'select',
    required: true,
    options: ['Cash', 'Venmo', 'Zelle', 'Cash App', 'Card', 'Check', 'Other'],
  },
  {
    key: 'source',
    label: 'Where the sale came from',
    type: 'select',
    allowOther: true,
    options: [
      'Facebook Marketplace',
      'Craigslist',
      'OfferUp',
      'Nextdoor',
      'Website',
      'Word of mouth',
      'Repeat customer',
    ],
  },
  { key: 'notes', label: 'Order notes', type: 'textarea' },
];
