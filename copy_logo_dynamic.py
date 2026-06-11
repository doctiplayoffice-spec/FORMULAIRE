import os
import shutil
home = os.path.expanduser("~")
src_dir = os.path.join(home, ".gemini", "antigravity", "brain", "eb349817-d3b1-4ef0-b709-e4ec288e10f6")
src_file = os.path.join(src_dir, "media__1781189675171.png")
try:
    shutil.copy(src_file, "logo.png")
    print("Done copying")
except Exception as e:
    print("Error copy:", e)
