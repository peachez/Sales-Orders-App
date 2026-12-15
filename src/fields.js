// ---------------------------------------------------------------------------
// FIELD DEFINITIONS - edit these lists to add/remove/reorder form fields.
//
// CUSTOMER_FIELDS become columns on the "Customers" sheet tab.
// ORDER_FIELDS become columns on the "Orders" sheet tab.
// The column header in the sheet is the `key`. New keys are added to the
// sheet automatically the first time a record using them is saved.
//
// type: 'text' | 'tel' | 'number' | 'money' | 'select' | 'textarea' | 'date' | 'checkbox
//
// select fields take `options` as STARTING values. The first time the app runs,
// they are copied into the "Options" tab of your sheet (one column per field,
// header = field key). After that the sheet is the source of truth: edit or
// reorder values there directly. Every dropdown also has an "Other (add new)..."
// choice; a value typed there is saved to that field's column in the Options tab
// and appears in the dropdown from then on.
// ---------------------------------------------------------------------------
export const CUSTOMER_FIELDS = [
  { key: 'firstName', label: 'First name', type: 'text', required: true, autoComplete: 'off' },
  { key: 'lastName', label: 'Last name', type: 'text', required: true, autoComplete: 'off' },
  { key: 'phone', label: 'Phone', type: 'tel', autoComplete: 'off' },
  { key: 'address', label: 'Address', type: 'text', autoComplete: 'off' },
  { key: 'notes', label: 'Customer notes', type: 'textarea' },
  { key: 'contact-when-product-available--ckbx', label: 'Enable', type: 'checkbox', group: 'Contact when product available' },
  { key: 'contact-when-product-available--unit', label: 'Unit', type: 'select', group: 'Contact when product available', optionsKey: 'itemUnit' },
  { key: 'contact-when-product-available--type', label: 'Type', type: 'select', group: 'Contact when product available', optionsKey: 'item' },
];

export const ORDER_FIELDS = [
  { key: 'orderDate', label: 'Order date', type: 'date', required: true, default: 'today' },
  { key: 'itemQty', label: 'Item quantity', type: 'number', required: true, default: 'name',
    defaultOrder: 0, },
  { key: 'itemUnit',
    label: 'Item Unit',
    type: 'select',
    required: true,
    options: ['Bundle','Tote','5 Gallon Bucket','Starter Kit'],
    default: 'name',
    defaultOrder: 1,
  },
  { key: 'item',
    label: 'Item',
    type: 'select',
    required: true,
    options: ['Pine', 'Mesquite', 'Cedar', 'Mulberry', 'Oak', 'Firepit'],
    default: 'name',
    defaultOrder: 2,
  },
  { key: 'amountPaid', label: 'Amount paid', type: 'money', required: true },
  { key: 'deliveryCharge', label: 'Delivery charge', type: 'money', required: false, description: 'Leave blank for pickup, mark 0 for free delivery, or enter a number for a delivery fee.' },
  {
    key: 'paymentMethod',
    label: 'How paid',
    type: 'select',
    required: true,
    options: ['Cash', 'Venmo', 'Zelle', 'Cash App', 'Card', 'Check'],
  },
  {
    key: 'source',
    label: 'Where the sale came from',
    type: 'select',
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
