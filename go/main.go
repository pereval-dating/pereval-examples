// Command sandbox simulates two platforms with dedicated sandbox keys.
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/pereval-dating/pereval-go/v2"
)

func member(name, gender string) *pereval.Member {
	now := time.Now().UTC()
	lat, lon := 55.75, 37.62
	photo := os.Getenv("PEREVAL_SANDBOX_PHOTO")
	if photo == "" {
		photo = "https://pereval.dating/sandbox/6.png"
	}
	return &pereval.Member{DisplayName: name, Gender: gender, BirthDate: "1994-09-17", AgeMin: 25, AgeMax: 40,
		Languages: []string{"en"}, City: pereval.City{Name: "Moscow", Country: "RU", Lat: &lat, Lon: &lon},
		Consent: pereval.Consent{Network: true, GivenAt: now, TextVersion: "2026-10-24"},
		Photos:  []string{photo}}
}

func waitVisible(ctx context.Context, c *pereval.Client, localID string) error {
	for attempt := 0; attempt < 20; attempt++ {
		status, err := c.Members.Status(ctx, localID)
		if err != nil {
			return err
		}
		if status.Moderation == "rejected" {
			return fmt.Errorf("test profile rejected")
		}
		if status.Visible {
			return nil
		}
		time.Sleep(3 * time.Second)
	}
	return fmt.Errorf("test profile is still not visible")
}

func run() (err error) {
	ctx := context.Background()
	origin := os.Getenv("PEREVAL_ORIGIN")
	if origin == "" {
		origin = "https://api.pereval.dating"
	}
	if os.Getenv("PARTNER_A") == os.Getenv("PARTNER_B") {
		return fmt.Errorf("set two different sandbox keys")
	}
	a, err := pereval.New(origin, os.Getenv("PARTNER_A"))
	if err != nil {
		return err
	}
	b, err := pereval.New(origin, os.Getenv("PARTNER_B"))
	if err != nil {
		return err
	}
	for _, c := range []*pereval.Client{a, b} {
		caps, e := c.Capabilities.Get(ctx)
		if e != nil {
			return e
		}
		if caps.Mode != "sandbox" || caps.ProtocolVersion != "2.0.0" {
			return fmt.Errorf("expected sandbox mode and protocol 2.0.0")
		}
	}
	cleanup := func(c *pereval.Client, id string) {
		if e := c.Members.Remove(ctx, id, "account_deleted"); e != nil {
			log.Println("cleanup failed", id, e)
			if err == nil {
				err = e
			}
		}
	}
	alice, bob := uuid.NewString(), uuid.NewString()
	defer cleanup(a, alice)
	x, err := a.Members.Upsert(ctx, alice, member("Alice", "female"))
	if err != nil {
		return err
	}
	defer cleanup(b, bob)
	y, err := b.Members.Upsert(ctx, bob, member("Bob", "male"))
	if err != nil {
		return err
	}
	if err := waitVisible(ctx, a, alice); err != nil {
		return err
	}
	if err := waitVisible(ctx, b, bob); err != nil {
		return err
	}
	page, err := a.Feed.List(ctx, alice, pereval.FeedParams{Limit: 50})
	if err != nil {
		return err
	}
	found := false
	for _, p := range page.Items {
		if p.NetworkID == y.NetworkID && p.Actions != nil && p.Actions.Like.Enabled {
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("Bob was absent from the first feed page or likes were unavailable")
	}
	_, err = a.Likes.Create(ctx, pereval.LikeRequest{LocalID: alice, NetworkID: y.NetworkID, ActionRef: uuid.NewString()})
	if err != nil {
		return err
	}
	incoming, err := b.Likes.List(ctx, bob, 50)
	if err != nil {
		return err
	}
	canReply := false
	for _, like := range incoming {
		p := like.From
		if p.NetworkID == x.NetworkID && p.Actions != nil && p.Actions.Like.Enabled {
			canReply = true
			break
		}
	}
	if !canReply {
		return fmt.Errorf("Alice's like was missing or a reply was unavailable")
	}
	match, err := b.Likes.Create(ctx, pereval.LikeRequest{LocalID: bob, NetworkID: x.NetworkID, ActionRef: uuid.NewString()})
	if err != nil {
		return err
	}
	if !match.Matched || match.MatchID == "" {
		return fmt.Errorf("no mutual match")
	}
	msg, err := b.Messages.Send(ctx, pereval.SendRequest{MatchID: match.MatchID, LocalID: bob, Text: "Hello!", ClientMessageID: uuid.NewString()})
	if err != nil {
		return err
	}
	messages, err := a.Messages.List(ctx, match.MatchID, alice, "", 10)
	if err != nil {
		return err
	}
	for _, m := range messages {
		if msg.MessageID != "" && m.MessageID == msg.MessageID && !m.Outgoing && m.Text == "Hello!" {
			fmt.Println("Alice found Bob. Both liked each other. Alice received:", m.Text)
			return nil
		}
	}
	return fmt.Errorf("message not found")
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
