"""Published pattern references; never universal garment consumption data.

Source image linked from Thread Theory's Fairfield product page, checked
3 December 2026. Values use the chart's metric units, not its rounded inch labels.
New patterns belong in this registry; no changes to AI garment builders needed.
"""
LOOKUP_PROFILES = {
    "fairfield_shirt_v1": {
        "garment_type": "shirt",
        "title": "Thread Theory - Fairfield Button-up Shirt",
        "source_url": "https://threadtheory.ca/collections/thread-theory-pdf-patterns/products/fairfield-button-up-shirt-pdf",
        "chart_url": "https://cdn.shopify.com/s/files/1/0371/0101/files/Pattern-Info-FB.jpg?v=1699651686",
        "default_width_cm": 150,
        "groups": {
            "average": {
                "label": "Average figures (XS-XXL)",
                "fabric_metres": {115: "2.9", 150: "2.1"},
                # size, chest circumference cm, published reference height cm
                "sizes": [("XS",92,171), ("S",97,174.8), ("M",102,178),
                          ("L",107,180.5), ("XL",112,183), ("XXL",117,185.5)],
            },
            "larger": {
                "label": "Larger figures (M-4XL)",
                "fabric_metres": {115: "2.9", 150: "2.3"},
                "sizes": [("M",102,170), ("L",107,172.5), ("XL",112,175),
                          ("XXL",117,177.5), ("3XL",122,179.5), ("4XL",127,180.8)],
            },
        },
    },
}
