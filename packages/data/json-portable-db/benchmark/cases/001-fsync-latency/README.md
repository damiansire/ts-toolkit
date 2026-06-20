# Benchmarks and Performance History

## The Detected Problem (Corruption Loophole)
During the database architecture audit, we detected that the asynchronous save (`flush`) presented a severe risk. The system wrote to the disk using `fs.writeFile` and subsequently executed `rename`. The problem is that Node.js transfers those bytes to the *Operating System Buffer* in RAM, but does not force the Kernel to magnetically record it immediately. If a power cut or a Kernel crash occurred right in that window, the atomic rename operation would have been declared successful by the OS, but the disk block contents would be empty or corrupted.

## The Applied Solution (Transactional Shielding)
To eradicate this problem and guarantee absolute durability, `Storage.save` was rewritten. *File Handles* were opened manually and the **`fh.datasync()`** call was injected prior to closing and the *rename*. This barrier is ruthless: it halts execution until the SSD/HDD controller replies that the information is effectively persisted in hardware.

## The Impact on Performance
Forcing hardware to comply with strict durability rules is not free. After applying the solution, when measuring with a load of **50,000 records**, we noticed that the total save time (`Flush`) went from `~9.3 ms` to `~16.7 ms`. 

A latent penalty **"X"** of approximately **~7.4 ms** extra was introduced.

### How does this impact "X" (`datasync`) scale?

> [!NOTE]
> This analysis currently considers **record count** as the primary scaling variable. The influence of individual record size or field density is not included in this document.

To foresee the future behavior of your portable database, we evaluated the penalty cost by stress:

1. **By Quantity of Records (*N* Volume):**
   The impact of hardware latency ($X$) **scales very little or almost nothing with respect to the amount of discrete entities**. The physical disk does not care about processing 1 large item or 100,000 small items that weigh exactly the same. The "bottleneck" of waiting for the controller does not grow drastically by having many JSON keys in the array. The real impact for volume *N* falls on the CPU (serialization and algorithmic sort), not on disk I/O.

2. **By Individual Record Size (Bytes *B*):**
   Here the impact of ($X$) scales in a **Linear O(B)** fashion. The `datasync` penalty is strictly dictated by the **Megabytes** amount of the *Payload*. If you keep 50,000 records, but heavily increase the number of fields, strings or arrays within each individual object, the size occupied by the `.tmp` file will be much larger. The disk will take noticeably more time (more physical blocks to map and flush through the port) delaying milliseconds in direct proportion to the final JSON weight.

## Successful Mitigation
Upon discovering how the disk bottlenecked speed, I made the decision to reduce latency on the "other side of the scale": V8's internal processing.
I incorporated the `sortOnSerialize = false` flag, silencing an unnecessary logarithmic algorithm.
In exchange, we lost the aesthetics of having sorted keys in the `.json`, but we gained almost ~6ms in raw CPU, successfully returning our ultra-secure function to the great and efficient **~10.9 milliseconds**.

---

### Reference: Local Execution Comparison

| Scenario (Dataset: 50k records) | Before (No `fsync`) | After (Secure `fsync`) | Impact / Difference |
| :--- | :--- | :--- | :--- |
| **Flush** (Default: *Sort ON*) | `9.38 ms` | `16.78 ms` | 🔴 **+7.40 ms** (Disk Latency) |
| **Insert** (Default: *Sort ON*) | `14.65 ms` | `16.90 ms` | 🟡 +2.25 ms |
| **Flush** (Optimized: *Sort OFF*) | `7.71 ms` | `10.98 ms` | 🟢 **-5.80 ms** (Savings vs New Default) |
| **Insert** (Optimizado: *Sort OFF*)| `10.59 ms`| `11.40 ms` | 🟢 Stable |

*(Raw values averaged from console running on the same hardware).*
