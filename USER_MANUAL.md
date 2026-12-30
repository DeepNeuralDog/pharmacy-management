# Pharmacy Management System - User Manual

Welcome to your Pharmacy Management System! This guide will help you understand how to use every feature of the application. Whether you're new to computers or an experienced user, this manual will walk you through everything step by step.

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Dashboard - Your Home Screen](#2-dashboard---your-home-screen)
3. [Managing Products (Medicines)](#3-managing-products-medicines)
4. [Inventory Management](#4-inventory-management)
5. [Managing Suppliers](#5-managing-suppliers)
6. [Purchase Orders](#6-purchase-orders)
7. [Sales & Point of Sale (POS)](#7-sales--point-of-sale-pos)
8. [Reports & Analytics](#8-reports--analytics)
9. [Common Daily Tasks](#9-common-daily-tasks)
10. [Glossary of Terms](#10-glossary-of-terms)
11. [Troubleshooting](#11-troubleshooting)

---

## 1. Getting Started

### How to Log In

1. Open your web browser (Chrome, Firefox, Safari, or Edge)
2. Go to your pharmacy system website
3. You will see the **Login** page with two boxes:
   - **Username** - Type your username here
   - **Password** - Type your password here
4. Click the green **"Log In"** button
5. If your username and password are correct, you will be taken to the Dashboard

**First Time Users:**
- Default username: `admin`
- Default password: `admin123`
- Please change your password after first login for security

**If you see an error:**
- Check that you typed your username and password correctly
- Make sure Caps Lock is not turned on
- Try typing your password again carefully

### Understanding the Navigation Menu

After logging in, you will see a menu bar at the top with these options:

| Menu Item | What It Does |
|-----------|--------------|
| **Dashboard** | Shows overview of your business |
| **Products** | Manage your medicine catalog |
| **Inventory** | Track stock levels and expiry dates |
| **Suppliers** | Manage your medicine suppliers |
| **Orders** | Create and track purchase orders |
| **Sales** | Make sales and view sales history |
| **Reports** | See business reports and charts |

Click any menu item to go to that section.

---

## 2. Dashboard - Your Home Screen

The Dashboard is the first screen you see after logging in. It shows you the most important information about your pharmacy at a glance.

### Key Numbers at the Top

You will see four boxes showing:

1. **Total Products** - How many different medicines you have in your catalog
2. **Stock Value** - The total worth of all your inventory in money
3. **Low Stock Items** - Medicines that need to be reordered (shown in yellow/orange if there are any)
4. **Expiring Soon** - Medicines expiring within 30 days (shown in red if there are any)

### Sales Summary

This section shows how much money your pharmacy has made:
- **Today's Sales** - Money earned today and number of sales
- **This Week** - Money earned this week
- **This Month** - Money earned this month

### Hot Selling Products

This list shows which medicines are selling the most in the last 7 days. This helps you know which products to keep in stock.

### Reorder Suggestions

This is a helpful list showing medicines that are running low. For each item, you can:
- Click **"Order"** to create a purchase order
- See the current stock versus the minimum level you should have

### Alerts Section

If there are urgent issues, you will see alert boxes:

- **Red Alert - Expired Items**: Some medicines have passed their expiry date. Click "Review" to see them.
- **Yellow Alert - Pending Fulfillment**: Prescriptions waiting to be filled. Click "Fulfill" to process them.
- **Blue Alert - Pending Orders**: Orders you placed that haven't arrived yet. Click "Track" to see them.

### Quick Action Button

The green **"New Sale"** button in the top right lets you quickly start a new sale.

---

## 3. Managing Products (Medicines)

### Viewing Your Products

1. Click **"Products"** in the menu
2. You will see all your medicines displayed as cards in a grid

Each product card shows:
- Medicine name (brand name)
- Generic name (the scientific name)
- Strength (like "500mg" or "10ml")
- Category (like "Antibiotics" or "Pain Relief")
- Current stock with a colored dot:
  - Green dot = Good stock
  - Yellow dot = Low stock
  - Red dot = Out of stock
- Selling price

### Finding a Specific Product

**Using Search:**
1. Type the medicine name in the search box at the top
2. The list will filter as you type

**Using Filters:**
- Click **"Category"** dropdown to show only medicines in a specific category
- Click filter pills: **All | In Stock | Low Stock | Out of Stock**

### Adding a New Product

1. Click the green **"Add Product"** button
2. A form will appear with sections to fill:

**Basic Information:**
- **Brand Name** (Required): Start typing and select from suggestions, or type a new name
- **Generic Name**: The scientific name (often fills automatically)
- **Barcode**: Scan or type the barcode number
- **Dosage Form**: Select from dropdown (Tablet, Capsule, Syrup, etc.)
- **Strength**: Like "500mg" or "100ml"
- **Category**: Select the medicine category
- **Manufacturer**: The company that makes it

**Packaging Structure (Important!):**

This tells the system how the medicine is packaged:

- **Base Unit**: The smallest unit you sell (tablet, capsule, bottle, etc.)
- **Primary Pack**: What holds multiple base units (strip, blister pack, etc.)
- **Units per Primary Pack**: How many tablets/capsules in one strip (example: 10)
- **Primary Packs per Box**: How many strips in one box (example: 3)
- **Boxes per Carton**: How many boxes in one carton (example: 12)

**Example:** Paracetamol 500mg
- Base Unit: Tablet
- Primary Pack: Strip
- Units per Primary Pack: 10 (10 tablets per strip)
- Primary Packs per Box: 10 (10 strips per box)
- Boxes per Carton: 20 (20 boxes per carton)

This means: 1 carton = 20 boxes = 200 strips = 2,000 tablets

**Pricing:**
- **Purchase Price**: What you pay to buy it (per single unit)
- **Selling Price**: What you charge customers (per single unit)
- **Reorder Level**: The system will warn you when stock falls to this number

3. Click **"Add Product"** to save

### Editing a Product

1. Find the product in the list
2. Click the **"Edit"** button (pencil icon) on the product card
3. You will go to the product detail page
4. Click **"Edit Product"** button
5. Make your changes
6. Click **"Save Changes"**

### Deleting a Product

1. Find the product in the list
2. Click the **"Delete"** button (trash icon) on the product card
3. A confirmation box will appear asking "Are you sure?"
4. Click **"Delete"** to confirm, or **"Cancel"** to go back

**Warning:** Deleting a product will also remove all its stock records. Only delete products you no longer sell.

---

## 4. Inventory Management

### Understanding the Inventory Page

Click **"Inventory"** in the menu. You will see three tabs:

1. **Low Stock** - Products that need reordering
2. **Expiring Soon** - Batches expiring within 90 days
3. **Expired** - Batches that have already expired

Each tab has a number showing how many items are in that category.

### Checking Low Stock Items

1. Click the **"Low Stock"** tab
2. You will see a table showing:
   - Product name
   - Current stock level
   - Reorder level (minimum you should have)
   - Status (Out of Stock, Critical, or Low Stock)

**Actions you can take:**
- Click **"Order"** to create a purchase order for that product
- Click **"Add Stock"** to directly add stock without a purchase order

### Checking Expiring Items

1. Click the **"Expiring Soon"** tab
2. You will see batches expiring within 90 days
3. The "Days Left" column shows:
   - Red badge = 7 days or less (very urgent!)
   - Yellow badge = 8-30 days (need attention)
   - Orange badge = 31-90 days (plan ahead)

**Tip:** Sell expiring items first, or offer discounts to move them before they expire.

### Checking Expired Items

1. Click the **"Expired"** tab
2. You will see all batches past their expiry date
3. Click **"Dispose"** to remove expired stock from your inventory

**Important:** Never sell expired medicines! It is dangerous and illegal.

### Adding New Stock (Importing Stock)

When you receive new medicines, you need to add them to your inventory:

1. Click the green **"Import Stock"** button
2. **Step 1 - Select Product:**
   - Type the product name in the search box
   - Click on the product from the suggestions
   - You will see the product details and packaging information

3. **Step 2 - Batch Details:**
   - **Batch Number**: Type the batch number from the medicine box (or click "Generate" for auto)
   - **Supplier**: Select the supplier you bought from (optional)
   - **Expiry Date**: Enter the expiry date from the medicine box (Required!)
   - **Manufacture Date**: Enter if printed on the box (optional)
   - **Purchase Price**: What you paid per unit (optional)

4. **Step 3 - Quantity:**
   - Select HOW you received the stock:
     - **Cartons** - If you received full cartons
     - **Boxes** - If you received boxes
     - **Strips/Packs** - If you received strips or blister packs
     - **Individual Units** - If you received loose tablets/bottles
   - Enter the number you received
   - The system will automatically calculate total units

5. Click **"Import X Units"** to save

**Example:** You received 2 cartons of Paracetamol (20 boxes per carton, 10 strips per box, 10 tablets per strip)
- Select "Cartons"
- Enter "2"
- System calculates: 2 × 20 × 10 × 10 = 4,000 tablets

### Viewing Stock Batches for a Product

1. Go to **Products** and find the product
2. Click the **"Batches"** button
3. You will see all stock batches with:
   - Batch number
   - Quantity remaining (out of original amount)
   - Expiry date with status badge
   - Manufacture date
   - Purchase price
   - Supplier name
   - Date received

### Deleting a Stock Batch

Sometimes you need to remove a batch (damaged goods, theft, disposal):

1. Go to the product's Batches page
2. Find the batch you want to delete
3. Click the trash icon button
4. A confirmation box will appear showing:
   - Batch number
   - Quantity that will be removed
   - Warning if there's still stock remaining
5. Click **"Delete Batch"** to confirm

---

## 5. Managing Suppliers

### Viewing Your Suppliers

1. Click **"Suppliers"** in the menu
2. You will see all your suppliers as cards

Each supplier card shows:
- Company name
- Contact person name
- Status (Active or Inactive)
- Phone number
- Email address
- Address
- Payment terms

### Adding a New Supplier

1. Click the green **"Add Supplier"** button
2. Fill in the form:
   - **Supplier Name** (Required): Company name
   - **Contact Person**: Main person you talk to
   - **Phone**: Phone number
   - **Email**: Email address
   - **Payment Terms**: Like "Cash on Delivery" or "Net 30 days"
   - **Address**: Full address
   - **Notes**: Any other information
   - **Status**: Active or Inactive
3. Click **"Add Supplier"** to save

### Editing a Supplier

1. Find the supplier in the list
2. Click the **"Edit"** button
3. Click **"Edit Supplier"** on the detail page
4. Make your changes
5. Click **"Save Changes"**

### Filtering Suppliers

Click filter pills at the top: **All | Active | Inactive**

---

## 6. Purchase Orders

Purchase orders help you track what medicines you've ordered from suppliers.

### Viewing Your Orders

1. Click **"Orders"** in the menu
2. You will see all purchase orders with:
   - Order number
   - Supplier name
   - Status (colored badge)
   - Total amount
   - Created date
   - Expected delivery date

**Order Statuses:**
- **Draft** (Gray) - Order not yet sent to supplier
- **Ordered** (Blue) - Order sent, waiting for delivery
- **Partial** (Yellow) - Some items received
- **Received** (Green) - All items received
- **Cancelled** (Red) - Order was cancelled

### Creating a New Order

1. Click the green **"New Order"** button
2. **Left side - Add Products:**
   - Type product name in search box
   - Click on a product to add it to the order
3. **Right side - Order Details:**
   - **Supplier**: Select from dropdown (Required)
   - **Expected Delivery**: When you expect to receive it
   - **Notes**: Any special instructions

4. **For each product in the order:**
   - Adjust quantity using + and - buttons
   - Enter unit price if different from default
   - Enter batch number if known
   - Enter expiry date if known

5. **Save the order:**
   - Click **"Save as Draft"** to save without sending
   - Click **"Submit Order"** to mark as ordered

### Processing a Received Order

When your order arrives:

1. Go to **Orders** and find the order
2. Click to open the order details
3. Click the green **"Receive Order"** button
4. A confirmation box will appear
5. Click **"Confirm Receive"**

**What happens:** The system automatically creates stock batches for all items and adds them to your inventory!

### Cancelling an Order

1. Open the order details
2. Click the red **"Cancel Order"** button
3. Confirm by clicking **"Yes, Cancel Order"**

**Note:** You can only cancel orders that are in Draft or Ordered status.

---

## 7. Sales & Point of Sale (POS)

### Viewing Sales History

1. Click **"Sales"** in the menu
2. You will see all past sales with:
   - Invoice number
   - Customer name (or "Walk-in")
   - Date and time
   - Total amount
   - Payment method
   - Status

### Making a New Sale

1. Click the green **"New Sale"** button
2. You will see the Point of Sale (POS) screen

**Left Side - Find Products:**
1. Type product name in the search box
2. Products will appear showing:
   - Name and strength
   - Price per unit
   - Stock available
   - Packaging info

**Adding to Cart - Choose Your Unit:**
For each product, you can sell by:
- **Carton** - Sell a full carton (highest price, biggest quantity)
- **Box** - Sell a full box
- **Strip/Pack** - Sell individual strips or packs
- **Single Unit** - Sell individual tablets/capsules (lowest price)

Click the unit button you want to add.

**Right Side - Shopping Cart:**
1. See all items added
2. For each item you can:
   - Change the sell unit using the dropdown
   - Adjust quantity with + and - buttons
   - Remove item with X button

**Enter Customer Info (Optional):**
- Customer Name
- Phone Number

**Apply Discount (Optional):**
- Enter discount amount in the Discount box

**Select Payment Method:**
Click one of: **Cash | Card | Mobile | Credit**

**For Cash Payments:**
- Enter the amount customer gave you
- System shows change to give back

**Complete the Sale:**
1. Click the green **"Complete Sale"** button
2. System will:
   - Record the sale
   - Reduce stock automatically
   - Show the sale receipt

### Example Sale

**Customer wants:** 2 boxes and 1 strip of Paracetamol 500mg

1. Search "Paracetamol 500mg"
2. Click **"Box"** button (adds 1 box to cart)
3. Click + button to make it 2 boxes
4. Click **"Strip"** button (adds 1 strip to cart)
5. Select payment method: **Cash**
6. Customer gives 500 taka
7. Enter 500 in "Amount Received"
8. System shows change
9. Click **"Complete Sale"**

---

## 8. Reports & Analytics

### Viewing Reports

1. Click **"Reports"** in the menu
2. Select time period: **7 Days | 30 Days | 90 Days | 1 Year**

### Understanding the Numbers

**Top Cards:**
- **Total Revenue** - All money earned from sales
- **Total Sales** - Number of sales transactions
- **Average Sale** - Average amount per transaction
- **Refunds** - Money returned to customers

**Sales Trend Chart:**
- Shows daily sales as a line graph
- Helps you see busy days and slow days

**Inventory Health:**
- **Stock Value (Cost)** - What your inventory cost you
- **Stock Value (Retail)** - What you can sell it for
- **Potential Profit** - Difference between cost and retail

**Top Selling Products:**
- List of your best-selling medicines
- Shows quantity sold and money earned

**Payment Methods:**
- Shows how customers prefer to pay
- Helps you plan for cash needs

---

## 9. Common Daily Tasks

### Morning Routine

1. **Log in** to the system
2. **Check Dashboard** for any alerts (expired items, low stock)
3. **Review "Expiring Soon"** tab in Inventory
4. **Check "Low Stock"** items and create orders if needed

### When Receiving Stock Delivery

1. Match delivery with your purchase order
2. Go to **Orders** → Find the order → Click **"Receive Order"**
3. Or go to **Inventory** → **"Import Stock"** for items without orders
4. Always enter:
   - Correct batch number
   - Correct expiry date
   - Correct quantity

### Making Sales Throughout the Day

1. Click **"New Sale"** or press the shortcut
2. Search for products
3. Select the correct unit (box, strip, tablet)
4. Enter quantity
5. Take payment
6. Complete sale

### End of Day

1. Review **Sales** for the day
2. Check **Reports** for daily summary
3. Note any issues for tomorrow

### Weekly Tasks

1. Review **Low Stock** items
2. Create **Purchase Orders** as needed
3. Check **Expiring Soon** items
4. Review **Top Selling** products

### Monthly Tasks

1. Review **Reports** for the month
2. Check **Expired** items and dispose properly
3. Review supplier performance
4. Update prices if needed

---

## 10. Glossary of Terms

| Term | Meaning |
|------|---------|
| **Base Unit** | The smallest unit of medicine (1 tablet, 1 capsule, 1 bottle) |
| **Primary Pack** | A package containing multiple base units (strip, blister, pack) |
| **Box** | A package containing multiple primary packs |
| **Carton** | A large package containing multiple boxes |
| **Batch Number** | Unique code printed on medicine packaging by manufacturer |
| **Expiry Date** | The date after which medicine should not be used |
| **Reorder Level** | Minimum stock level - when stock reaches this, you should order more |
| **Stock Batch** | A specific quantity of medicine with the same batch number |
| **SKU** | Stock Keeping Unit - a unique code for each product |
| **POS** | Point of Sale - the sales counter/checkout system |
| **Invoice** | A document showing what was sold and for how much |
| **Walk-in Customer** | A customer who comes without prior appointment |

---

## 11. Troubleshooting

### "I can't log in"

- Check that you're typing the correct username and password
- Make sure Caps Lock is OFF
- Try refreshing the page and trying again
- Contact your administrator if problem continues

### "I can't find a product"

- Try searching by brand name OR generic name
- Check spelling
- Make sure the product has been added to the system
- Check if filters are hiding it (click "All" to see everything)

### "Stock numbers are wrong"

- Check if someone else made a sale
- Review recent sales in the Sales page
- Check if stock was imported with wrong quantity
- Check the product's Batches page for details

### "I made a mistake in a sale"

- Contact your administrator for refund processing
- Do NOT try to delete sales records

### "The page is not loading"

- Check your internet connection
- Try refreshing the page (press F5)
- Try closing and reopening the browser
- Contact your IT support if problem continues

### "I accidentally deleted something"

- Deleted products and batches cannot be recovered
- Contact your administrator immediately
- In the future, double-check before clicking delete

### "Expiry dates are showing wrong"

- Make sure you entered the correct date when importing stock
- Check that dates are in the correct format
- Edit the batch if needed (delete and re-import with correct date)

---

## Need More Help?

If you have questions not covered in this manual:

1. Contact your pharmacy administrator
2. Check with your IT support team
3. Report issues at the support portal

---

**Remember:** Always double-check important entries like expiry dates, quantities, and prices. When in doubt, ask for help!

---

*Last Updated: August 2026*
*Version: 1.0*
