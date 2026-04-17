# DataPulse ETL Plan

This project uses the six datasets required by the assignment and maps them into a normalized e-commerce schema.

## Source Mapping

| Source file | Target tables |
| --- | --- |
| `data.csv` | `products`, `orders`, `order_items`, `users` |
| `E-commerce Customer Behavior - Sheet1.csv` | `users`, `customer_profiles` |
| `Train.csv` | `shipments` |
| `Amazon Sale Report.csv` | `products`, `categories`, `orders`, `order_items`, `shipments` metadata |
| `Pakistan Largest Ecommerce Dataset.csv` | `orders`, `order_items`, `products`, `categories`, payment fields |
| `amazon_reviews_us_Electronics_v1_00.tsv` | `reviews`, review-backed `products`, `categories` |

`ratings_Electronics (1).csv` is not required anymore because the TSV review dataset has richer review text and helpfulness metadata.

## Target Schema

The loader creates and fills:

- `users`
- `customer_profiles`
- `stores`
- `categories`
- `products`
- `orders`
- `order_items`
- `shipments`
- `reviews`

The script intentionally samples large files so the demo database stays fast while still proving all six datasets were integrated.

## Recommended Demo Scale

- Users: 300-700
- Products: 2,000-6,000
- Orders: 6,000-15,000
- Order items: 8,000-25,000
- Shipments: 6,000-12,000
- Reviews: 8,000-20,000

## Run

From the project root:

```powershell
& .\ai-agent\venv\Scripts\python.exe .\scripts\etl\load_ecommerce_data.py --reset --apply
```

Optional flags:

```powershell
--raw-dir "C:\Users\yusuf\OneDrive\Desktop\temiz dataset"
--review-limit 12000
--online-limit 8000
--pakistan-limit 8000
--amazon-limit 5000
--shipping-limit 8000
```

Use `--dry-run` instead of `--apply` to validate file access without writing to the database.
