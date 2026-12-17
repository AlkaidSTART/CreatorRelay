CREATE TABLE IF NOT EXISTS creator_center_links(
                platform_id TEXT PRIMARY KEY,
                platform_name TEXT NOT NULL,
                url TEXT NOT NULL,
                sort_order INTEGER NOT NULL,
                updated_at TEXT NOT NULL
            );
            INSERT OR IGNORE INTO creator_center_links(platform_id, platform_name, url, sort_order, updated_at) VALUES
                ('douyin', '抖音', 'https://creator.douyin.com/', 1, '2026-11-25T00:00:00Z'),
                ('xiaohongshu', '小红书', 'https://creator.xiaohongshu.com/new/home', 2, '2026-11-25T00:00:00Z'),
                ('zhihu', '知乎', 'https://www.zhihu.com/signin?next=%2F', 3, '2026-11-25T00:00:00Z'),
                ('wechat', '微信公众号', 'https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN', 4, '2026-11-25T00:00:00Z'),
                ('kuaishou', '快手', 'https://cp.kuaishou.com/profile', 5, '2026-11-25T00:00:00Z'),
                ('bilibili', '哔哩哔哩', 'https://member.bilibili.com/platform/home', 6, '2026-11-25T00:00:00Z'),
                ('juejin', '稀土掘金', 'https://juejin.cn/creator/home', 7, '2026-11-25T00:00:00Z'),
                ('csdn', 'CSDN', 'https://mp.csdn.net/', 8, '2026-11-25T00:00:00Z');