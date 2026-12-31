import sys
from PIL import Image, ImageChops, ImageFilter

approved = Image.open(sys.argv[1]).convert("RGB")
actual = Image.open(sys.argv[2]).convert("RGB")
screen = sys.argv[3] if len(sys.argv) > 3 else ""
width = approved.width
if screen == "08":
    height = min(approved.height, actual.height - 56, 834 if width == 400 else approved.height)
    approved = approved.crop((240 if width == 1280 else 0, 136, width, height))
    actual = actual.crop((240 if width == 1280 else 0, 192, width, height + 56))
else:
    common_width = min(approved.width, actual.width)
    common_height = min(approved.height, actual.height)
    approved = approved.crop((0, 0, common_width, common_height))
    actual = actual.crop((0, 0, common_width, common_height))

def edge_difference(first, second):
    expanded = ImageChops.subtract(first, second.filter(ImageFilter.MaxFilter(3)))
    contracted = ImageChops.subtract(second.filter(ImageFilter.MinFilter(3)), first)
    difference = ImageChops.lighter(expanded, contracted)
    red, green, blue = difference.split()
    return ImageChops.lighter(ImageChops.lighter(red, green), blue).point(lambda value: 255 if value > 60 else 0)

mask = ImageChops.lighter(edge_difference(approved, actual), edge_difference(actual, approved))
print(f"{100 * mask.histogram()[255] / (approved.width * approved.height):.3f}%", mask.getbbox())
